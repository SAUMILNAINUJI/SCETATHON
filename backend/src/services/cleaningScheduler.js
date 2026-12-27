import CleaningSchedule from '../models/CleaningSchedule.js'
import CleaningTask from '../models/CleaningTask.js'
import Complaint from '../models/Complaint.js'
import { recordAuditEvent } from '../utils/auditEvents.js'
import { calculateCleaningPriority } from './cleaningPriority.js'
import { notifyTaskAssignment } from '../utils/taskNotifications.js'

const DAY_MS = 24 * 60 * 60 * 1000
const LOOKAHEAD_DAYS = 7
const MISSED_OCCURRENCE_GRACE_MS = DAY_MS
const multipleDailyHours = [6, 13, 20]

function utcDayStart(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
}

function occurrenceAt(day, hour, minute) {
  return new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hour, minute))
}

function scheduleWeekdays(schedule, frequency, startAt) {
  if (schedule.daysOfWeek.length) return schedule.daysOfWeek
  const firstDay = startAt.getUTCDay()
  return frequency === 'twice-weekly'
    ? [firstDay, (firstDay + 3) % 7]
    : [firstDay]
}

function getOccurrences(schedule, resource, now, horizonEnd) {
  const startAt = new Date(schedule.startAt)
  const earliest = new Date(Math.max(startAt.getTime(), now.getTime() - MISSED_OCCURRENCE_GRACE_MS))
  const frequency = resource.cleaningFrequency
  const results = []

  if (frequency === 'daily' || frequency === 'multiple-daily' || frequency === 'weekly' || frequency === 'twice-weekly') {
    const firstDay = utcDayStart(earliest)
    const lastDay = utcDayStart(horizonEnd)
    const weekdays = frequency === 'weekly' || frequency === 'twice-weekly'
      ? new Set(scheduleWeekdays(schedule, frequency, startAt))
      : null
    for (let day = firstDay; day <= lastDay; day = new Date(day.getTime() + DAY_MS)) {
      const hours = frequency === 'multiple-daily'
        ? multipleDailyHours
        : [startAt.getUTCHours()]
      if (weekdays && !weekdays.has(day.getUTCDay())) continue
      for (const hour of hours) {
        const minute = frequency === 'multiple-daily' ? 0 : startAt.getUTCMinutes()
        const occurrence = occurrenceAt(day, hour, minute)
        if (occurrence >= startAt && occurrence >= earliest && occurrence <= horizonEnd) results.push(occurrence)
      }
    }
    return results
  }

  const intervalDays = frequency === 'fortnightly'
    ? 14
    : frequency === 'monthly'
      ? 30
      : frequency === 'custom'
        ? resource.customFrequencyDays
        : null
  if (!intervalDays || !Number.isInteger(intervalDays) || intervalDays < 1) return results

  const intervalMs = intervalDays * DAY_MS
  const firstIndex = Math.max(0, Math.ceil((earliest.getTime() - startAt.getTime()) / intervalMs))
  for (let index = firstIndex; ; index += 1) {
    const occurrence = new Date(startAt.getTime() + index * intervalMs)
    if (occurrence > horizonEnd) break
    if (occurrence >= earliest) results.push(occurrence)
  }
  return results
}

async function complaintCountsByResource() {
  const rows = await Complaint.aggregate([
    { $match: { status: { $in: ['open', 'assigned', 'in-progress'] }, resource: { $exists: true, $ne: null }, linkedComplaint: null } },
    { $group: { _id: '$resource', count: { $sum: 1 } } },
  ])
  return new Map(rows.map((row) => [row._id.toString(), row.count]))
}

export async function refreshActiveTaskPriorities(now = new Date()) {
  const tasks = await CleaningTask.find({ status: { $in: ['scheduled', 'pending', 're-clean-required'] } })
    .populate('resource', 'usageScore')
    .lean()
  if (!tasks.length) return 0

  const complaintCounts = await complaintCountsByResource()
  const updates = tasks.map((task) => {
    const priority = calculateCleaningPriority({
      usageScore: task.resource?.usageScore,
      complaintCount: complaintCounts.get(task.resource?._id.toString()) || 0,
      scheduledAt: task.scheduledAt,
      now,
    })
    return {
      updateOne: {
        filter: { _id: task._id },
        update: { $set: priority },
      },
    }
  })
  await CleaningTask.bulkWrite(updates, { ordered: false })
  return tasks.length
}

export async function generateScheduledTasks({ now = new Date(), daysAhead = LOOKAHEAD_DAYS } = {}) {
  if (!Number.isInteger(daysAhead) || daysAhead < 1 || daysAhead > 31) {
    throw new RangeError('Task generation horizon must be between 1 and 31 days.')
  }
  const horizonEnd = new Date(now.getTime() + daysAhead * DAY_MS)
  const schedules = await CleaningSchedule.find({ enabled: true })
    .populate('resource', 'name cleaningFrequency customFrequencyDays usageScore')
    .populate('assignedContractor', 'fullName role status')
    .lean()
  const complaintCounts = await complaintCountsByResource()
  let generated = 0
  let skippedInactiveContractors = 0

  for (const schedule of schedules) {
    if (!schedule.resource) continue
    if (schedule.assignedContractor?.role !== 'contractor' || schedule.assignedContractor.status !== 'active') {
      skippedInactiveContractors += 1
      continue
    }
    const occurrences = getOccurrences(schedule, schedule.resource, now, horizonEnd)
    for (const scheduledAt of occurrences) {
      const priority = calculateCleaningPriority({
        usageScore: schedule.resource.usageScore,
        complaintCount: complaintCounts.get(schedule.resource._id.toString()) || 0,
        scheduledAt,
        now,
      })
      let result
      try {
        result = await CleaningTask.updateOne(
          { schedule: schedule._id, occurrenceAt: scheduledAt },
          {
            $setOnInsert: {
              title: `Clean ${schedule.resource.name}`,
              resource: schedule.resource._id,
              schedule: schedule._id,
              occurrenceAt: scheduledAt,
              scheduledAt,
              assignedContractor: schedule.assignedContractor._id,
              status: scheduledAt <= now ? 'pending' : 'scheduled',
              assignmentVersion: 0,
              ...priority,
            },
          },
          { upsert: true, runValidators: true },
        )
      } catch (error) {
        if (error.code !== 11000) throw error
        const duplicate = await CleaningTask.exists({ schedule: schedule._id, occurrenceAt: scheduledAt })
        if (!duplicate) throw error
      }
      if (result.upsertedCount) generated += 1
      const task = await CleaningTask.findOne({ schedule: schedule._id, occurrenceAt: scheduledAt })
      if (!task) throw new Error('Generated cleaning task could not be loaded.')
      if (result.upsertedCount) {
        await recordAuditEvent({
          action: 'task-created',
          resource: schedule.resource._id,
          task: task._id,
          details: { message: 'Automatically generated from a cleaning schedule.' },
        })
        await recordAuditEvent({
          action: 'task-contractor-assigned',
          resource: schedule.resource._id,
          task: task._id,
          details: { message: `Automatically assigned to ${schedule.assignedContractor.fullName}.` },
        })
      }
      await notifyTaskAssignment({
        recipient: schedule.assignedContractor._id,
        task,
        message: `New cleaning task for ${schedule.resource.name}.`,
      })
    }
  }

  const reprioritized = await refreshActiveTaskPriorities(now)
  return { generated, reprioritized, skippedInactiveContractors, horizonDays: daysAhead }
}
