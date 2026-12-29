import mongoose from 'mongoose'
import path from 'node:path'
import AuditEvent from '../models/AuditEvent.js'
import CleaningTask from '../models/CleaningTask.js'
import Complaint from '../models/Complaint.js'
import TaskNotification from '../models/TaskNotification.js'
import TaskSubmission from '../models/TaskSubmission.js'
import User from '../models/User.js'
import { calculateCleaningPriority } from '../services/cleaningPriority.js'
import {
  getAuthorizedTaskPhoto,
  getTaskDashboard,
  requestTaskReclean,
  reviewCleaningSubmission,
  startCleaningTask,
  submitCleaningEvidence,
  verifyTaskResource,
} from '../services/cleaningTaskWorkflow.js'
import { contractorCoversResource } from '../utils/contractorAssignments.js'
import { cleaningUploadsDirectory, isSafePhotoFilename } from '../utils/cleaningUploads.js'
import { notifyTaskAssignment } from '../utils/taskNotifications.js'
import { recordAuditEvent } from '../utils/auditEvents.js'
import { supervisorCanAccessResource, supervisorResourceIds } from '../utils/supervisorResourceScope.js'

const ACTIVE_TASK_STATUSES = ['scheduled', 'pending', 'in-progress', 'pending-verification', 're-clean-required']
const ASSIGNABLE_TASK_STATUSES = ['scheduled', 'pending', 're-clean-required']
const OVERDUE_TASK_STATUSES = ['scheduled', 'pending', 'in-progress', 're-clean-required']

function readPagination(query) {
  const page = Number.parseInt(query.page ?? '1', 10)
  const limit = Number.parseInt(query.limit ?? '20', 10)
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) return null
  return { page, limit }
}

function roleTaskFilter(user) {
  if (user.role === 'contractor') return { assignedContractor: user._id }
  if (user.role === 'worker') return { assignedWorker: user._id }
  return {}
}

async function complaintCounts(resourceIds) {
  if (!resourceIds.length) return new Map()
  const counts = await Complaint.aggregate([
    { $match: { resource: { $in: resourceIds }, status: { $in: ['open', 'assigned', 'in-progress'] }, linkedComplaint: null } },
    { $group: { _id: '$resource', count: { $sum: 1 } } },
  ])
  return new Map(counts.map((row) => [row._id.toString(), row.count]))
}

function extractResourceLocation(resource) {
  if (!resource) return { floor: null, block: null, building: null }
  const location = { floor: null, block: null, building: null }
  let current = resource.parent
  while (current && typeof current === 'object') {
    if (current.type === 'floor') location.floor = current.name
    else if (current.type === 'block') location.block = current.name
    else if (current.type === 'building') location.building = current.name
    current = current.parent
  }
  return location
}

function taskResponse(task, complaintCount, now) {
  const priority = calculateCleaningPriority({
    usageScore: task.resource?.usageScore,
    complaintCount,
    scheduledAt: task.scheduledAt,
    now,
  })
  const complaint = task.complaint
  if (complaint) {
    complaint.photos = (complaint.photos || []).map((photo) => ({
      ...photo,
      url: `/complaints/${complaint._id}/photos/${photo.filename}`,
    }))
  }
  const resource = task.resource
    ? { ...task.resource, location: extractResourceLocation(task.resource) }
    : task.resource
  return {
    ...task,
    resource,
    id: task._id.toString(),
    priorityScore: priority.priorityScore,
    priorityFactors: priority.priorityFactors,
    isOverdue: OVERDUE_TASK_STATUSES.includes(task.status) && task.scheduledAt < now,
  }
}

export async function listTasks(req, res, next) {
  try {
    const pagination = readPagination(req.query)
    if (!pagination) return res.status(400).json({ status: 'error', message: 'Page must be positive and limit must be between 1 and 100.' })
    const validStatuses = [...ACTIVE_TASK_STATUSES, 'completed', 'cancelled', 'overdue', 'rejected']
    if (req.query.status && !validStatuses.includes(req.query.status)) {
      return res.status(400).json({ status: 'error', message: 'Choose a valid cleaning-task status.' })
    }
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : ''
    if (search.length > 100) return res.status(400).json({ status: 'error', message: 'Search must be 100 characters or fewer.' })

    const now = new Date()
    const baseFilter = roleTaskFilter(req.user)
    const scopedResourceIds = await supervisorResourceIds(req.user)
    if (scopedResourceIds) baseFilter.resource = { $in: scopedResourceIds }
    const filter = { ...baseFilter }
    if (req.query.status === 'overdue') {
      filter.status = { $in: OVERDUE_TASK_STATUSES }
      filter.scheduledAt = { $lt: now }
    } else if (req.query.status === 'rejected') {
      filter.status = 're-clean-required'
      const recleanTaskIds = await CleaningTask.distinct('_id', { ...baseFilter, status: 're-clean-required' })
      filter.latestSubmission = {
        $in: recleanTaskIds.length
          ? await TaskSubmission.find({ task: { $in: recleanTaskIds }, status: 'rejected' }).distinct('_id')
          : [],
      }
    } else if (req.query.status) {
      filter.status = req.query.status
    }
    if (search) filter.title = { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' }
    if (req.query.resourceId) {
      if (!mongoose.isValidObjectId(req.query.resourceId)) {
        return res.status(400).json({ status: 'error', message: 'Choose a valid campus resource.' })
      }
      if (scopedResourceIds && !scopedResourceIds.includes(req.query.resourceId)) {
        return res.status(403).json({ status: 'error', message: 'This resource is outside your assigned campus areas.' })
      }
      filter.resource = req.query.resourceId
    }
    if (req.query.from || req.query.to) {
      const range = filter.scheduledAt && typeof filter.scheduledAt === 'object' ? { ...filter.scheduledAt } : {}
      if (req.query.from) {
        const fromDate = new Date(req.query.from)
        if (Number.isNaN(fromDate.getTime())) return res.status(400).json({ status: 'error', message: 'Invalid start date filter.' })
        range.$gte = fromDate
      }
      if (req.query.to) {
        const toDate = new Date(req.query.to)
        if (Number.isNaN(toDate.getTime())) return res.status(400).json({ status: 'error', message: 'Invalid end date filter.' })
        range.$lte = toDate
      }
      filter.scheduledAt = range
    }

    const [tasks, total, completed, overdue, pending, filteredTotal] = await Promise.all([
      CleaningTask.find(filter)
        .populate({
          path: 'resource',
          select: 'name resourceId type usageScore parent',
          populate: {
            path: 'parent',
            select: 'name type parent',
            populate: {
              path: 'parent',
              select: 'name type parent',
              populate: { path: 'parent', select: 'name type' },
            },
          },
        })
        .populate('complaint', 'title description category photos')
        .populate('assignedContractor', 'fullName role')
        .populate('assignedWorker', 'fullName role')
        .populate({
          path: 'latestSubmission',
          populate: { path: 'worker verifiedBy reCleanRequestedBy rejectedBy', select: 'fullName role' },
        })
        .sort({ priorityScore: -1, scheduledAt: 1 })
        .skip((pagination.page - 1) * pagination.limit)
        .limit(pagination.limit)
        .lean(),
      CleaningTask.countDocuments(baseFilter),
      CleaningTask.countDocuments({ ...baseFilter, status: 'completed' }),
      CleaningTask.countDocuments({ ...baseFilter, status: { $in: OVERDUE_TASK_STATUSES }, scheduledAt: { $lt: now } }),
      CleaningTask.countDocuments({ ...baseFilter, status: { $in: ['scheduled', 'pending'] }, scheduledAt: { $gte: now } }),
      CleaningTask.countDocuments(filter),
    ])
    const counts = await complaintCounts(tasks.map((task) => task.resource?._id).filter(Boolean))

    return res.json({
      status: 'ok',
      tasks: tasks.map((task) => taskResponse(task, counts.get(task.resource?._id.toString()) || 0, now)),
      summary: { total, pending, overdue, completed },
      pagination: { ...pagination, total: filteredTotal, pages: Math.ceil(filteredTotal / pagination.limit) },
    })
  } catch (error) {
    return next(error)
  }
}

export async function listEligibleWorkers(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.query.taskId)) {
      return res.status(400).json({ status: 'error', message: 'Choose a valid cleaning task.' })
    }
    const task = await CleaningTask.findById(req.query.taskId).select('resource assignedContractor status')
    if (!task || !ASSIGNABLE_TASK_STATUSES.includes(task.status)) {
      return res.status(404).json({ status: 'error', message: 'Open cleaning task not found.' })
    }
    if (req.user.role === 'contractor' && task.assignedContractor?.toString() !== req.user._id.toString()) {
      return res.status(404).json({ status: 'error', message: 'Open task not found in your contractor assignments.' })
    }
    if (req.user.role === 'supervisor' && !await supervisorCanAccessResource(req.user, task.resource)) {
      return res.status(403).json({ status: 'error', message: 'This task is outside your assigned campus areas.' })
    }
    if (!task.assignedContractor) return res.status(409).json({ status: 'error', message: 'Assign this task to a contractor before selecting a worker.' })
    const workers = await User.find({
      role: 'worker',
      status: 'active',
      contractor: task.assignedContractor,
    })
      .select('fullName email employeeId')
      .sort({ fullName: 1 })
      .lean()
    return res.json({ status: 'ok', workers })
  } catch (error) {
    return next(error)
  }
}

export async function assignTaskWorker(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.taskId) || !mongoose.isValidObjectId(req.body.workerId)) {
      return res.status(400).json({ status: 'error', message: 'Choose a valid cleaning task and worker.' })
    }
    const task = await CleaningTask.findOne({
      _id: req.params.taskId,
      status: { $in: ASSIGNABLE_TASK_STATUSES },
    })
    if (!task) return res.status(404).json({ status: 'error', message: 'Open cleaning task not found.' })
    if (req.user.role === 'contractor' && task.assignedContractor?.toString() !== req.user._id.toString()) {
      return res.status(404).json({ status: 'error', message: 'Open task not found in your contractor assignments.' })
    }
    if (req.user.role === 'supervisor' && !await supervisorCanAccessResource(req.user, task.resource)) {
      return res.status(403).json({ status: 'error', message: 'This task is outside your assigned campus areas.' })
    }
    if (!task.assignedContractor) return res.status(409).json({ status: 'error', message: 'Assign this task to a contractor before selecting a worker.' })
    const worker = await User.findOne({
      _id: req.body.workerId,
      contractor: task.assignedContractor,
      role: 'worker',
      status: 'active',
    }).select('_id fullName')
    if (!worker) return res.status(400).json({ status: 'error', message: 'Choose one of your active workers.' })
    if (task.assignedWorker?.toString() === worker._id.toString()) {
      await notifyTaskAssignment({
        recipient: worker._id,
        task,
        message: `New cleaning task assigned by ${req.user.fullName}.`,
      })
      return res.json({ status: 'ok', task, message: 'This worker is already assigned.' })
    }

    const updatedTask = await CleaningTask.findOneAndUpdate(
      { _id: task._id, assignedContractor: task.assignedContractor, status: { $in: ASSIGNABLE_TASK_STATUSES }, assignmentVersion: task.assignmentVersion },
      { $set: { assignedWorker: worker._id }, $inc: { assignmentVersion: 1 } },
      { returnDocument: 'after', runValidators: true },
    )
    if (!updatedTask) return res.status(409).json({ status: 'error', message: 'This task assignment changed. Refresh and try again.' })
    await recordAuditEvent({
      actor: req.user,
      action: 'task-worker-assigned',
      resource: task.resource,
      task: task._id,
      details: { message: `Assigned to ${worker.fullName}.` },
    })
    await notifyTaskAssignment({
      recipient: worker._id,
      task: updatedTask,
      message: `New cleaning task assigned by ${req.user.fullName}.`,
    })
    const populated = await CleaningTask.findById(updatedTask._id)
      .populate('resource', 'name resourceId type usageScore')
      .populate('assignedContractor', 'fullName role')
      .populate('assignedWorker', 'fullName role')
      .lean()
    return res.json({ status: 'ok', task: populated })
  } catch (error) {
    return next(error)
  }
}

export async function assignTaskContractor(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.taskId) || !mongoose.isValidObjectId(req.body.contractorId)) {
      return res.status(400).json({ status: 'error', message: 'Choose a valid cleaning task and contractor.' })
    }
    const [task, contractor] = await Promise.all([
      CleaningTask.findOne({ _id: req.params.taskId, status: { $in: ASSIGNABLE_TASK_STATUSES } }),
      User.findOne({ _id: req.body.contractorId, role: 'contractor', status: 'active' }).select('_id fullName'),
    ])
    if (!task) return res.status(404).json({ status: 'error', message: 'Open cleaning task not found.' })
    if (!contractor) return res.status(400).json({ status: 'error', message: 'Choose an active contractor account.' })
    if (task.assignedContractor?.toString() === contractor._id.toString()) {
      await notifyTaskAssignment({
        recipient: contractor._id,
        task,
        message: `A cleaning task was assigned to you by ${req.user.fullName}.`,
      })
      return res.json({ status: 'ok', task, message: 'This contractor is already assigned.' })
    }
    if (!await contractorCoversResource(contractor._id, task.resource)) {
      return res.status(400).json({ status: 'error', message: 'Assign this resource or one of its parent campus areas to the contractor first.' })
    }

    const updatedTask = await CleaningTask.findOneAndUpdate(
      { _id: task._id, status: { $in: ASSIGNABLE_TASK_STATUSES }, assignmentVersion: task.assignmentVersion },
      {
        $set: { assignedContractor: contractor._id },
        $unset: { assignedWorker: 1 },
        $inc: { assignmentVersion: 1 },
      },
      { returnDocument: 'after', runValidators: true },
    )
    if (!updatedTask) return res.status(409).json({ status: 'error', message: 'This task assignment changed. Refresh and try again.' })
    await recordAuditEvent({
      actor: req.user,
      action: 'task-contractor-assigned',
      resource: task.resource,
      task: task._id,
      details: { message: `Assigned to ${contractor.fullName}.` },
    })
    await notifyTaskAssignment({
      recipient: contractor._id,
      task: updatedTask,
      message: `A cleaning task was assigned to you by ${req.user.fullName}.`,
    })
    const populated = await CleaningTask.findById(updatedTask._id)
      .populate('resource', 'name resourceId type usageScore')
      .populate('assignedContractor', 'fullName role')
      .populate('assignedWorker', 'fullName role')
      .lean()
    return res.json({ status: 'ok', task: populated })
  } catch (error) {
    return next(error)
  }
}

export async function completeTask(req, res, next) {
  return res.status(409).json({
    status: 'error',
    message: 'Submit cleaning evidence from the worker task workflow. A supervisor must verify the submission.',
  })
}

export async function taskDashboard(req, res, next) {
  try {
    const result = await getTaskDashboard(req.user)
    if (result.error) return res.status(result.error.status).json({ status: 'error', message: result.error.message })
    return res.json({ status: 'ok', dashboard: result })
  } catch (error) {
    return next(error)
  }
}

export async function verifyResourceForTask(req, res, next) {
  try {
    const result = await verifyTaskResource({
      taskId: req.params.taskId,
      workerId: req.user._id,
      qrValue: req.body.qrValue,
    })
    if (result.error) return res.status(result.error.status).json({ status: 'error', message: result.error.message })
    return res.json({ status: 'ok', task: result.task, message: 'Scanned QR code matches this assigned resource.' })
  } catch (error) {
    return next(error)
  }
}

export async function startTaskCleaning(req, res, next) {
  try {
    const result = await startCleaningTask({ taskId: req.params.taskId, workerId: req.user._id })
    if (result.error) return res.status(result.error.status).json({ status: 'error', message: result.error.message })
    return res.json({ status: 'ok', task: result.task })
  } catch (error) {
    return next(error)
  }
}

export async function submitTaskCleaning(req, res, next) {
  try {
    const result = await submitCleaningEvidence({
      taskId: req.params.taskId,
      worker: req.user,
      body: req.body,
      files: req.files,
    })
    if (result.error) return res.status(result.error.status).json({ status: 'error', message: result.error.message })
    return res.status(201).json({ status: 'ok', task: result.task, submission: result.submission })
  } catch (error) {
    return next(error)
  }
}

export async function requestReclean(req, res, next) {
  try {
    const result = await requestTaskReclean({
      taskId: req.params.taskId,
      contractorId: req.user._id,
      reason: req.body.reason,
    })
    if (result.error) return res.status(result.error.status).json({ status: 'error', message: result.error.message })
    return res.json({ status: 'ok', task: result.task, submission: result.submission })
  } catch (error) {
    return next(error)
  }
}

export async function verifyTaskSubmission(req, res, next) {
  try {
    const action = req.body.action || 'approve'
    const submissionId = req.body.submissionId
    const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : ''

    if (submissionId && mongoose.isValidObjectId(submissionId)) {
      const task = await CleaningTask.findById(req.params.taskId)
      if (!task) return res.status(404).json({ status: 'error', message: 'Cleaning task not found.' })
      if (req.user.role === 'supervisor' && !await supervisorCanAccessResource(req.user, task.resource)) {
        return res.status(403).json({ status: 'error', message: 'This task is outside your assigned campus areas.' })
      }
      const otherPendingCount = await TaskSubmission.countDocuments({
        task: task._id,
        status: 'pending-verification',
        _id: { $ne: submissionId },
      })
      if (otherPendingCount > 0 || task.latestSubmission?.toString() !== submissionId) {
        if (!['approve', 'reject'].includes(action)) {
          return res.status(400).json({ status: 'error', message: 'Choose approve or reject.' })
        }
        if (action === 'reject' && (reason.length < 5 || reason.length > 500)) {
          return res.status(400).json({ status: 'error', message: 'A review reason must be between 5 and 500 characters.' })
        }
        const now = new Date()
        const update = action === 'approve'
          ? { $set: { status: 'verified', verifiedBy: req.user._id, verifiedAt: now } }
          : { $set: { status: 'rejected', rejectionReason: reason, rejectedBy: req.user._id, rejectedAt: now } }
        const submission = await TaskSubmission.findOneAndUpdate(
          { _id: submissionId, task: task._id, status: 'pending-verification' },
          update,
          { returnDocument: 'after', runValidators: true },
        )
        if (!submission) return res.status(404).json({ status: 'error', message: 'Pending submission not found.' })
        if (action === 'reject') {
          await CleaningTask.updateOne({ _id: task._id }, { $set: { status: 're-clean-required' } })
        }
        await recordAuditEvent({
          actor: req.user,
          action: action === 'approve' ? 'task-submission-verified' : 'task-submission-rejected',
          resource: task.resource,
          task: task._id,
          submission: submission._id,
          details: { stage: submission.stage || 'after', message: reason || `Supervisor ${action === 'approve' ? 'approved' : 'rejected'} ${submission.stage || 'evidence'} stage photo.` },
        }).catch(() => {})
        return res.json({ status: 'ok', task, submission })
      }
    }

    const result = await reviewCleaningSubmission({
      taskId: req.params.taskId,
      supervisor: req.user,
      action,
      reason: req.body.reason,
    })
    if (result.error) return res.status(result.error.status).json({ status: 'error', message: result.error.message })
    return res.json({ status: 'ok', task: result.task, submission: result.submission, record: result.record })
  } catch (error) {
    return next(error)
  }
}

export async function listTaskAuditEvents(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.query.taskId)) {
      return res.status(400).json({ status: 'error', message: 'Choose a valid cleaning task.' })
    }
    const task = await CleaningTask.findById(req.query.taskId).select('resource')
    if (!task) return res.status(404).json({ status: 'error', message: 'Cleaning task not found.' })
    if (req.user.role === 'supervisor' && !await supervisorCanAccessResource(req.user, task.resource)) {
      return res.status(403).json({ status: 'error', message: 'This task is outside your assigned campus areas.' })
    }
    const events = await AuditEvent.find({ task: task._id })
      .populate('actor', 'fullName role')
      .populate('resource', 'name resourceId')
      .populate('submission', 'attempt status')
      .sort({ occurredAt: -1 })
      .limit(100)
      .lean()
    return res.json({ status: 'ok', events })
  } catch (error) {
    return next(error)
  }
}

export async function serveTaskPhoto(req, res, next) {
  try {
    if (!isSafePhotoFilename(req.params.filename)) {
      return res.status(404).json({ status: 'error', message: 'Cleaning photo was not found.' })
    }
    const result = await getAuthorizedTaskPhoto({
      submissionId: req.params.submissionId,
      filename: req.params.filename,
      user: req.user,
    })
    if (result.error) return res.status(result.error.status).json({ status: 'error', message: result.error.message })
    res.set('Cache-Control', 'private, no-store')
    return res.sendFile(path.join(cleaningUploadsDirectory, result.photo.filename), (error) => {
      if (error && !res.headersSent) next(error)
    })
  } catch (error) {
    return next(error)
  }
}

export async function listTaskNotifications(req, res, next) {
  try {
    const limit = Number.parseInt(req.query.limit ?? '10', 10)
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      return res.status(400).json({ status: 'error', message: 'Notification limit must be between 1 and 50.' })
    }
    const [notifications, unreadCount] = await Promise.all([
      TaskNotification.find({ recipient: req.user._id })
        .populate({
          path: 'task',
          select: 'title scheduledAt status resource',
          populate: { path: 'resource', select: 'name resourceId' },
        })
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean(),
      TaskNotification.countDocuments({ recipient: req.user._id, readAt: { $exists: false } }),
    ])
    return res.json({ status: 'ok', notifications, unreadCount })
  } catch (error) {
    return next(error)
  }
}

export async function markTaskNotificationRead(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.notificationId)) {
      return res.status(400).json({ status: 'error', message: 'Notification ID is invalid.' })
    }
    const notification = await TaskNotification.findOneAndUpdate(
      { _id: req.params.notificationId, recipient: req.user._id },
      { $set: { readAt: new Date() } },
      { returnDocument: 'after', runValidators: true },
    )
    if (!notification) return res.status(404).json({ status: 'error', message: 'Assignment notification not found.' })
    return res.json({ status: 'ok', notification })
  } catch (error) {
    return next(error)
  }
}

export async function contractorReviewEvidence(req, res, next) {
  try {
    const { taskId } = req.params
    const { action, submissionId, reason = '' } = req.body || {}
    if (!mongoose.isValidObjectId(taskId) || !mongoose.isValidObjectId(submissionId)) {
      return res.status(400).json({ status: 'error', message: 'Invalid task or submission ID.' })
    }
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ status: 'error', message: 'Action must be approve or reject.' })
    }
    const trimmedReason = typeof reason === 'string' ? reason.trim().slice(0, 500) : ''
    if (action === 'reject' && trimmedReason.length < 5) {
      return res.status(400).json({ status: 'error', message: 'Enter a rejection reason of at least 5 characters.' })
    }

    const task = await CleaningTask.findOne({ _id: taskId, assignedContractor: req.user._id })
    if (!task) return res.status(404).json({ status: 'error', message: 'Task not found in your contractor assignments.' })

    const submission = await TaskSubmission.findOne({ _id: submissionId, task: task._id, status: 'pending-verification' })
    if (!submission) return res.status(404).json({ status: 'error', message: 'Pending evidence submission not found.' })

    const now = new Date()
    if (action === 'approve') {
      submission.contractorReview = {
        status: 'approved',
        reviewedBy: req.user._id,
        reviewedAt: now,
        reason: '',
      }
      await submission.save()
      await recordAuditEvent({
        actor: req.user,
        action: 'contractor-evidence-approved',
        resource: task.resource,
        task: task._id,
        complaint: task.complaint,
        submission: submission._id,
        details: { message: 'Contractor approved worker evidence and forwarded to supervisor.' },
      }).catch(() => {})
      if (task.complaint) {
        await Complaint.findByIdAndUpdate(task.complaint, {
          $push: {
            updates: {
              actor: req.user._id,
              kind: 'progress',
              message: 'Contractor approved worker evidence and forwarded it for supervisor verification.',
              status: 'in-progress',
            },
          },
        }).catch(() => {})
      }
      return res.json({ status: 'ok', message: 'Evidence approved and sent to supervisor for verification.', submission })
    }

    // Reject path
    submission.contractorReview = {
      status: 'rejected',
      reviewedBy: req.user._id,
      reviewedAt: now,
      reason: trimmedReason,
    }
    submission.status = 'rejected'
    submission.rejectionReason = trimmedReason
    submission.rejectedBy = req.user._id
    submission.rejectedAt = now
    await submission.save()

    task.status = 're-clean-required'
    task.latestSubmission = submission._id
    await task.save()

    await recordAuditEvent({
      actor: req.user,
      action: 'contractor-evidence-rejected',
      resource: task.resource,
      task: task._id,
      complaint: task.complaint,
      submission: submission._id,
      details: { message: `Contractor rejected evidence: ${trimmedReason}` },
    }).catch(() => {})

    if (task.complaint) {
      await Complaint.findByIdAndUpdate(task.complaint, {
        $push: {
          updates: {
            actor: req.user._id,
            kind: 'rejected',
            message: `Contractor rejected worker evidence: ${trimmedReason}`,
            status: 'in-progress',
          },
        },
      }).catch(() => {})
    }

    if (task.assignedWorker) {
      await notifyTaskAssignment({
        recipient: task.assignedWorker,
        task,
        message: `Evidence rejected by contractor: ${trimmedReason}. Please re-clean and submit new photos.`,
      }).catch(() => {})
    }

    return res.json({ status: 'ok', message: 'Evidence rejected and moved to history.', submission })
  } catch (error) {
    return next(error)
  }
}
