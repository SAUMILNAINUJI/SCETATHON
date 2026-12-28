import Complaint from '../models/Complaint.js'
import ComplaintNotification from '../models/ComplaintNotification.js'
import ComplaintPolicy from '../models/ComplaintPolicy.js'
import User from '../models/User.js'
import { recordAuditEvent } from '../utils/auditEvents.js'

export const DEFAULT_RESOLUTION_HOURS = 24
export const DEFAULT_ESCALATION_AFTER_HOURS = 24
const activeStatuses = ['open', 'assigned', 'in-progress']

export async function getComplaintPolicy() {
  return ComplaintPolicy.findOneAndUpdate(
    { key: 'default' },
    { $setOnInsert: { key: 'default' } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  )
}

export function policyResponse(policy) {
  return {
    resolutionHours: Object.fromEntries(policy.resolutionHours),
    escalationAfterHours: policy.escalationAfterHours ?? DEFAULT_ESCALATION_AFTER_HOURS,
  }
}

export async function notifyComplaintUsers({ recipients, complaint, type, message }) {
  const uniqueIds = [...new Set(recipients.filter(Boolean).map((recipient) => (recipient._id ?? recipient).toString()))]
  if (!uniqueIds.length) return
  await ComplaintNotification.insertMany(uniqueIds.map((recipient) => ({
    recipient,
    complaint: complaint._id,
    type,
    message,
  })))
}

export async function notifyActiveSupervisors(complaint, type, message) {
  const supervisors = await User.find({ role: 'supervisor', status: 'active' }).select('_id').lean()
  await notifyComplaintUsers({
    recipients: supervisors.map(({ _id }) => _id),
    complaint,
    type,
    message,
  })
}

export async function escalateRepeatedComplaint(complaint, actor, reason) {
  const now = new Date()
  const escalated = await Complaint.findOneAndUpdate(
    { _id: complaint._id, qualityEscalatedAt: null },
    {
      $set: { qualityEscalatedAt: now },
      $push: {
        escalationHistory: { level: 'admin', reason, actor: actor?._id ?? null, escalatedAt: now },
        updates: { actor: actor?._id ?? null, kind: 'escalated', message: reason, status: complaint.status },
      },
    },
    { returnDocument: 'after', runValidators: true },
  )
  if (!escalated) return null

  await recordAuditEvent({
    actor,
    action: 'complaint-escalated',
    resource: escalated.resource,
    complaint: escalated._id,
    details: { escalationLevel: 'admin', message: reason },
  })
  const admins = await User.find({ role: 'admin', status: 'active' }).select('_id').lean()
  await notifyComplaintUsers({
    recipients: admins.map(({ _id }) => _id),
    complaint: escalated,
    type: 'escalated',
    message: `Complaint escalated after repeated unsuccessful follow-up: ${escalated.title}.`,
  })
  return escalated
}

export async function syncComplaintFromCleaningTask({ task, status, actor, kind, message }) {
  if (!task.complaint) return null
  const complaint = await Complaint.findById(task.complaint)
  if (!complaint) throw new Error('The complaint linked to this cleaning task no longer exists.')

  complaint.status = status
  if (status === 'resolved') complaint.resolvedAt = new Date()
  else complaint.resolvedAt = undefined
  if (kind === 'rejected') complaint.rejectionCount += 1
  complaint.updates.push({ actor: actor?._id ?? null, kind, message, status })
  await complaint.save()

  await recordAuditEvent({
    actor,
    action: kind === 'rejected' ? 'complaint-work-rejected' : status === 'resolved' ? 'complaint-resolved' : 'complaint-progress',
    resource: complaint.resource,
    complaint: complaint._id,
    task: task._id,
    details: { message },
  })
  const notificationType = kind === 'rejected' ? 'rejected' : status === 'resolved' ? 'resolved' : 'updated'
  await notifyComplaintUsers({
    recipients: [complaint.reporter, complaint.assignedSupervisor],
    complaint,
    type: notificationType,
    message: message.slice(0, 230),
  })
  await propagateLinkedComplaintUpdate(complaint, {
    actor: actor?._id,
    message,
    type: notificationType,
    kind,
  })

  if (complaint.rejectionCount >= 2 || complaint.reopenCount >= 2) {
    await escalateRepeatedComplaint(
      complaint,
      actor,
      'The complaint was rejected or reopened at least twice and requires administrator review.',
    )
  }
  return complaint
}

export async function propagateLinkedComplaintUpdate(complaint, { actor, message, type = 'updated', kind = 'status', excludeId } = {}) {
  const linkedReports = await Complaint.find({
    linkedComplaint: complaint._id,
    status: { $ne: 'closed' },
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  })

  for (const linked of linkedReports) {
    const linkedStatus = complaint.status === 'closed' ? 'resolved' : complaint.status
    linked.status = linkedStatus
    linked.assignedSupervisor = complaint.assignedSupervisor
    linked.responsibleTeam = complaint.responsibleTeam
    linked.resolutionDueAt = complaint.resolutionDueAt
    linked.resolvedAt = linkedStatus === 'resolved' ? complaint.resolvedAt || new Date() : undefined
    if (linkedStatus === 'open') {
      linked.supervisorEscalatedAt = undefined
      linked.escalatedAt = undefined
    }
    linked.updates.push({
      actor: actor || null,
      kind,
      message: `Linked issue update: ${message}`,
      status: linkedStatus,
    })
    await linked.save()
    await notifyComplaintUsers({
      recipients: [linked.reporter],
      complaint: linked,
      type,
      message: `Update on the issue linked to your report: ${message.slice(0, 170)}`,
    })
  }
}

function descriptionTokens(value) {
  return new Set(
    value.toLowerCase().match(/[a-z0-9]{3,}/g)?.filter((token) => !['the', 'and', 'for', 'with', 'this', 'that', 'from'].includes(token)) || [],
  )
}

function similarity(left, right) {
  const first = descriptionTokens(left)
  const second = descriptionTokens(right)
  if (!first.size || !second.size) return 0
  let intersection = 0
  for (const token of first) if (second.has(token)) intersection += 1
  return intersection / (first.size + second.size - intersection)
}

export async function findPotentialDuplicates(complaint, { limit = 5, now = new Date() } = {}) {
  const since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
  const candidates = await Complaint.find({
    _id: { $ne: complaint._id },
    resource: complaint.resource,
    category: complaint.category,
    status: { $in: activeStatuses },
    linkedComplaint: null,
    createdAt: { $gte: since },
  })
    .populate('reporter', 'fullName')
    .populate('assignedSupervisor', 'fullName')
    .sort({ createdAt: -1 })
    .limit(25)
    .lean()

  return candidates
    .map((candidate) => ({ ...candidate, similarity: Math.round(similarity(complaint.description, candidate.description) * 100) }))
    .sort((left, right) => right.similarity - left.similarity || right.createdAt - left.createdAt)
    .slice(0, limit)
}

export async function escalateOverdueComplaints(now = new Date()) {
  const policy = await getComplaintPolicy()
  const escalationAfterHours = policy.escalationAfterHours ?? DEFAULT_ESCALATION_AFTER_HOURS
  const adminEscalationCutoff = new Date(now.getTime() - escalationAfterHours * 60 * 60 * 1000)
  const overdue = await Complaint.find({
    status: { $in: activeStatuses },
    resolutionDueAt: { $lte: now },
    linkedComplaint: null,
  }).select('_id reporter title resource resolutionDueAt status assignedSupervisor supervisorEscalatedAt escalatedAt').lean()

  let supervisorEscalations = 0
  let adminEscalations = 0

  for (const item of overdue) {
    const complaint = await Complaint.findOneAndUpdate(
      { _id: item._id, supervisorEscalatedAt: null, status: { $in: activeStatuses } },
      {
        $set: { supervisorEscalatedAt: now },
        $push: {
          escalationHistory: {
            level: 'supervisor',
            reason: 'The configured resolution deadline passed without resolution.',
            escalatedAt: now,
          },
          updates: {
            actor: null,
            kind: 'escalated',
            message: 'This complaint is overdue and has been escalated to the supervisor team.',
            status: item.status,
          },
        },
      },
      { returnDocument: 'after' },
    )
    if (complaint) {
      await recordAuditEvent({
        action: 'complaint-escalated',
        resource: complaint.resource,
        complaint: complaint._id,
        details: { escalationLevel: 'supervisor', message: 'The configured resolution deadline passed.' },
      })
      const recipients = await User.find({ role: 'supervisor', status: 'active' }).select('_id').lean()
      await notifyComplaintUsers({
        recipients: [...recipients.map(({ _id }) => _id), ...(complaint.assignedSupervisor ? [complaint.assignedSupervisor] : [])],
        complaint,
        type: 'overdue',
        message: `Overdue complaint: ${complaint.title}.`,
      })
      supervisorEscalations += 1
    }

    if (item.resolutionDueAt > adminEscalationCutoff || item.escalatedAt) continue
    const escalated = await Complaint.findOneAndUpdate(
      { _id: item._id, escalatedAt: null, status: { $in: activeStatuses } },
      {
        $set: { escalatedAt: now },
        $push: {
          escalationHistory: {
            level: 'admin',
            reason: 'The complaint remained unresolved after the supervisor escalation period.',
            escalatedAt: now,
          },
          updates: {
            actor: null,
            kind: 'escalated',
            message: 'This complaint remained unresolved and has been escalated to the campus administrator.',
            status: item.status,
          },
        },
      },
      { returnDocument: 'after' },
    )
    if (escalated) {
      await recordAuditEvent({
        action: 'complaint-escalated',
        resource: escalated.resource,
        complaint: escalated._id,
        details: { escalationLevel: 'admin', message: 'The complaint remained unresolved after supervisor escalation.' },
      })
      const admins = await User.find({ role: 'admin', status: 'active' }).select('_id').lean()
      await notifyComplaintUsers({
        recipients: admins.map(({ _id }) => _id),
        complaint: escalated,
        type: 'escalated',
        message: `Escalated complaint requires administrator attention: ${escalated.title}.`,
      })
      adminEscalations += 1
    }
  }

  return { supervisorEscalations, adminEscalations }
}
