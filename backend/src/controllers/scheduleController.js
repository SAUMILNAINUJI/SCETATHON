import mongoose from 'mongoose'
import CampusResource, { CLEANING_FREQUENCIES } from '../models/CampusResource.js'
import CleaningSchedule from '../models/CleaningSchedule.js'
import CleaningTask from '../models/CleaningTask.js'
import User from '../models/User.js'
import { generateScheduledTasks } from '../services/cleaningScheduler.js'
import { recordAdminActivity } from '../utils/adminActivity.js'
import { recordAuditEvent } from '../utils/auditEvents.js'
import { contractorCoversResource } from '../utils/contractorAssignments.js'
import { notifyTaskAssignment } from '../utils/taskNotifications.js'

export async function listCleaningSchedules(req, res, next) {
  try {
    const schedules = await CleaningSchedule.find()
      .populate('resource', 'name resourceId type cleaningFrequency customFrequencyDays usageScore')
      .populate('assignedContractor', 'fullName email status')
      .sort({ updatedAt: -1 })
      .lean()
    return res.json({ status: 'ok', schedules })
  } catch (error) {
    return next(error)
  }
}

export async function saveCleaningSchedule(req, res, next) {
  try {
    const {
      resourceId,
      cleaningFrequency,
      customFrequencyDays,
      startAt: startAtInput,
      daysOfWeek: daysOfWeekInput = [],
      contractorId,
      enabled = true,
    } = req.body

    if (!mongoose.isValidObjectId(resourceId)) {
      return res.status(400).json({ status: 'error', message: 'Choose a valid campus resource.' })
    }
    if (!CLEANING_FREQUENCIES.includes(cleaningFrequency)) {
      return res.status(400).json({ status: 'error', message: 'Choose a valid cleaning frequency.' })
    }
    const startAt = new Date(startAtInput)
    if (!startAtInput || Number.isNaN(startAt.getTime())) {
      return res.status(400).json({ status: 'error', message: 'Choose a valid schedule start date and time.' })
    }
    const parsedCustomDays = customFrequencyDays == null || customFrequencyDays === ''
      ? undefined
      : Number(customFrequencyDays)
    if (cleaningFrequency === 'custom' && (!Number.isInteger(parsedCustomDays) || parsedCustomDays < 1 || parsedCustomDays > 365)) {
      return res.status(400).json({ status: 'error', message: 'Custom cleaning interval must be between 1 and 365 days.' })
    }
    if (typeof enabled !== 'boolean') {
      return res.status(400).json({ status: 'error', message: 'Schedule enabled must be true or false.' })
    }
    if (!Array.isArray(daysOfWeekInput) || daysOfWeekInput.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) {
      return res.status(400).json({ status: 'error', message: 'Choose valid schedule weekdays.' })
    }
    const daysOfWeek = [...new Set(daysOfWeekInput)]
    if (daysOfWeek.length !== daysOfWeekInput.length) {
      return res.status(400).json({ status: 'error', message: 'A weekday can only be selected once.' })
    }
    if (cleaningFrequency === 'weekly' && daysOfWeek.length !== 1) {
      return res.status(400).json({ status: 'error', message: 'Select one weekday for a weekly schedule.' })
    }
    if (cleaningFrequency === 'twice-weekly' && daysOfWeek.length !== 2) {
      return res.status(400).json({ status: 'error', message: 'Select two weekdays for a twice-weekly schedule.' })
    }
    if (!['weekly', 'twice-weekly'].includes(cleaningFrequency) && daysOfWeek.length) {
      return res.status(400).json({ status: 'error', message: 'Weekdays are only configurable for weekly schedules.' })
    }
    if (!mongoose.isValidObjectId(contractorId)) {
      return res.status(400).json({ status: 'error', message: 'Assign this schedule to an active contractor.' })
    }

    const [resource, contractor] = await Promise.all([
      CampusResource.findById(resourceId),
      User.findOne({ _id: contractorId, role: 'contractor', status: 'active' }).select('_id'),
    ])
    if (!resource) return res.status(404).json({ status: 'error', message: 'Campus resource not found.' })
    if (!contractor) return res.status(400).json({ status: 'error', message: 'Choose an active contractor account.' })
    if (!await contractorCoversResource(contractor._id, resource._id)) {
      return res.status(400).json({ status: 'error', message: 'Assign this resource or one of its parent campus areas to the contractor first.' })
    }

    const schedule = await CleaningSchedule.findOneAndUpdate(
      { resource: resource._id },
      {
        $set: { startAt, daysOfWeek, assignedContractor: contractor._id, enabled },
        $setOnInsert: { resource: resource._id, createdBy: req.user._id },
      },
      { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
    )
    resource.cleaningFrequency = cleaningFrequency
    resource.customFrequencyDays = cleaningFrequency === 'custom' ? parsedCustomDays : undefined
    await resource.save()

    await recordAdminActivity({
      actor: req.user,
      action: 'schedule-configured',
      description: `Configured ${cleaningFrequency} cleaning for ${resource.name}`,
      targetType: 'resource',
      targetId: resource._id,
    })

    const populatedSchedule = await CleaningSchedule.findById(schedule._id)
      .populate('resource', 'name resourceId type cleaningFrequency customFrequencyDays usageScore')
      .populate('assignedContractor', 'fullName email status')
      .lean()
    return res.json({ status: 'ok', schedule: populatedSchedule })
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ status: 'error', message: 'A schedule already exists for this campus resource. Refresh and try again.' })
    }
    return next(error)
  }
}

export async function generateTasksNow(req, res, next) {
  try {
    const result = await generateScheduledTasks()
    return res.json({ status: 'ok', result })
  } catch (error) {
    return next(error)
  }
}

export async function createManualTask(req, res, next) {
  try {
    const {
      resourceId,
      title,
      scheduledAt: scheduledAtInput,
      contractorId,
      workerId,
    } = req.body

    if (!mongoose.isValidObjectId(resourceId)) {
      return res.status(400).json({ status: 'error', message: 'Choose a valid campus resource.' })
    }
    const cleanTitle = typeof title === 'string' ? title.trim() : ''
    if (cleanTitle.length < 2 || cleanTitle.length > 160) {
      return res.status(400).json({ status: 'error', message: 'Enter a task title between 2 and 160 characters.' })
    }
    const scheduledAt = new Date(scheduledAtInput)
    if (!scheduledAtInput || Number.isNaN(scheduledAt.getTime())) {
      return res.status(400).json({ status: 'error', message: 'Choose a valid date and time.' })
    }

    const resource = await CampusResource.findById(resourceId).select('_id name resourceId').lean()
    if (!resource) return res.status(404).json({ status: 'error', message: 'Campus resource not found.' })

    let assignedContractor = null
    if (contractorId) {
      if (!mongoose.isValidObjectId(contractorId)) {
        return res.status(400).json({ status: 'error', message: 'Choose a valid contractor.' })
      }
      const contractor = await User.findOne({ _id: contractorId, role: 'contractor', status: 'active' }).select('_id').lean()
      if (!contractor) return res.status(400).json({ status: 'error', message: 'Choose an active contractor account.' })
      if (!await contractorCoversResource(contractor._id, resource._id)) {
        return res.status(400).json({ status: 'error', message: 'Assign this resource or one of its parent areas to the contractor first.' })
      }
      assignedContractor = contractor._id
    }

    let assignedWorker = null
    if (workerId) {
      if (!mongoose.isValidObjectId(workerId)) {
        return res.status(400).json({ status: 'error', message: 'Choose a valid worker.' })
      }
      const workerQuery = { _id: workerId, role: 'worker', status: 'active' }
      const worker = await User.findOne(workerQuery).select('_id contractor').lean()
      if (!worker) return res.status(400).json({ status: 'error', message: 'Choose an active worker account.' })
      if (assignedContractor && worker.contractor?.toString() !== assignedContractor.toString()) {
        return res.status(400).json({ status: 'error', message: 'Selected worker does not belong to this contractor.' })
      }
      assignedWorker = worker._id
      if (!assignedContractor && worker.contractor) {
        assignedContractor = worker.contractor
      }
    }

    const task = await CleaningTask.create({
      title: cleanTitle,
      resource: resource._id,
      scheduledAt,
      ...(assignedContractor ? { assignedContractor } : {}),
      ...(assignedWorker ? { assignedWorker } : {}),
      status: assignedWorker ? 'pending' : 'scheduled',
      assignmentVersion: assignedWorker ? 1 : 0,
    })

    await recordAuditEvent({
      actor: req.user,
      action: 'task-created',
      resource: resource._id,
      task: task._id,
      details: { message: `Manual cleaning task scheduled: ${cleanTitle}` },
    }).catch(() => {})

    if (assignedWorker) {
      await notifyTaskAssignment({
        recipient: assignedWorker,
        task,
        message: `You have been assigned: ${cleanTitle} (${resource.name}).`,
      }).catch(() => {})
    }

    await recordAdminActivity({
      actor: req.user,
      action: 'task-created',
      description: `Scheduled task "${cleanTitle}" for ${resource.name}`,
      targetType: 'resource',
      targetId: resource._id,
    }).catch(() => {})

    const populated = await CleaningTask.findById(task._id)
      .populate('resource', 'name resourceId type')
      .populate('assignedContractor', 'fullName role')
      .populate('assignedWorker', 'fullName role')
      .lean()

    return res.status(201).json({ status: 'ok', task: { ...populated, id: populated._id.toString() } })
  } catch (error) {
    return next(error)
  }
}
