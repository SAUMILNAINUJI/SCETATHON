import { randomUUID } from 'node:crypto'
import { mkdir, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import mongoose from 'mongoose'
import AuditEvent from '../models/AuditEvent.js'
import CleaningRecord from '../models/CleaningRecord.js'
import CleaningTask from '../models/CleaningTask.js'
import Complaint from '../models/Complaint.js'
import TaskNotification from '../models/TaskNotification.js'
import TaskSubmission from '../models/TaskSubmission.js'
import User from '../models/User.js'
import { recordAuditEvent } from '../utils/auditEvents.js'
import { extractResourceId } from '../utils/resourceQr.js'
import { syncComplaintFromCleaningTask } from './complaintWorkflow.js'
import { calculateStaffScore } from './hygieneAnalytics.js'
import { supervisorCanAccessResource, supervisorResourceIds } from '../utils/supervisorResourceScope.js'
import {
  cleaningUploadsDirectory,
  imageExtension,
  isSupportedImage,
  photoPath,
} from '../utils/cleaningUploads.js'

export const CLEANING_CHECKLIST_KEYS = [
  'floorsCleaned',
  'surfacesSanitized',
  'wasteDisposed',
  'suppliesChecked',
]

const STARTABLE_STATUSES = ['scheduled', 'pending', 're-clean-required']

function failure(status, message) {
  return { error: { status, message } }
}

function workflowError(status, message) {
  const error = new Error(message)
  error.statusCode = status
  return error
}

function validChecklist(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false
  const keys = Object.keys(input)
  return keys.length === CLEANING_CHECKLIST_KEYS.length
    && keys.every((key) => CLEANING_CHECKLIST_KEYS.includes(key))
    && CLEANING_CHECKLIST_KEYS.every((key) => input[key] === true)
}

function parseChecklist(input) {
  if (typeof input !== 'string') return null
  try {
    return JSON.parse(input)
  } catch {
    return null
  }
}

function collectPhotos(files, fieldName) {
  return files?.[fieldName] || []
}

async function removeStoredFiles(paths) {
  await Promise.all(paths.map(async (filePath) => {
    try {
      await unlink(filePath)
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }))
}

async function notifyRecipients(recipients, task, type, message, attempt) {
  const uniqueIds = [...new Set(recipients.filter(Boolean).map((recipient) => recipient.toString()))]
  await Promise.all(uniqueIds.map((recipient) => TaskNotification.updateOne(
    { recipient, task: task._id, type, assignmentVersion: attempt },
    { $setOnInsert: { message } },
    { upsert: true, runValidators: true },
  )))
}

export async function verifyTaskResource({ taskId, workerId, qrValue }) {
  if (!mongoose.isValidObjectId(taskId)) return failure(400, 'Cleaning task ID is invalid.')
  const scannedResourceId = extractResourceId(qrValue)
  if (!scannedResourceId) return failure(400, 'Scan a valid i-Swachh resource QR code.')

  const task = await CleaningTask.findOne({
    _id: taskId,
    assignedWorker: workerId,
    status: { $in: STARTABLE_STATUSES },
  }).populate('resource', 'name resourceId type')
  if (!task) return failure(404, 'Open task not found in your worker assignments.')
  if (scannedResourceId !== task.resource.resourceId) {
    return failure(400, 'The scanned QR code does not match the resource assigned to this task.')
  }

  task.resourceVerifiedAt = new Date()
  await task.save()
  await recordAuditEvent({
    actor: { _id: workerId, role: 'worker' },
    action: 'task-qr-scanned',
    resource: task.resource._id,
    task: task._id,
    details: { qrResourceId: task.resource.resourceId },
  })
  return { task }
}

export async function startCleaningTask({ taskId, workerId }) {
  if (!mongoose.isValidObjectId(taskId)) return failure(400, 'Cleaning task ID is invalid.')
  const recentScan = new Date(Date.now() - 15 * 60 * 1000)
  const task = await CleaningTask.findOneAndUpdate(
    {
      _id: taskId,
      assignedWorker: workerId,
      status: { $in: STARTABLE_STATUSES },
      resourceVerifiedAt: { $gte: recentScan },
    },
    {
      $set: { status: 'in-progress', startedAt: new Date() },
    },
    { returnDocument: 'after', runValidators: true },
  ).populate('resource', 'name resourceId type')
  if (!task) return failure(409, 'Verify the assigned resource QR code before starting this task.')
  await recordAuditEvent({
    actor: { _id: workerId, role: 'worker' },
    action: 'task-started',
    resource: task.resource._id,
    task: task._id,
  })
  await syncComplaintFromCleaningTask({
    task,
    status: 'in-progress',
    actor: { _id: workerId, role: 'worker' },
    kind: 'status',
    message: 'The assigned worker scanned the resource QR code and started the complaint task.',
  })
  return { task }
}

export async function submitCleaningEvidence({ taskId, worker, body, files }) {
  if (!mongoose.isValidObjectId(taskId)) return failure(400, 'Cleaning task ID is invalid.')
  const beforeFiles = collectPhotos(files, 'beforePhotos')
  const afterFiles = collectPhotos(files, 'afterPhotos')
  const checklist = parseChecklist(body.checklist)
  if (!validChecklist(checklist)) {
    return failure(400, 'Complete every item in the cleaning checklist before submitting.')
  }
  const remarks = typeof body.remarks === 'string' ? body.remarks.trim() : ''
  if (remarks.length > 500) return failure(400, 'Remarks must be 500 characters or fewer.')
  const hygieneScore = body.hygieneScore === '' || body.hygieneScore == null
    ? undefined
    : Number(body.hygieneScore)
  if (hygieneScore !== undefined && (!Number.isInteger(hygieneScore) || hygieneScore < 0 || hygieneScore > 100)) {
    return failure(400, 'Hygiene score must be a whole number from 0 to 100.')
  }

  const clientRequestId = typeof body.clientRequestId === 'string' && body.clientRequestId.trim()
    ? body.clientRequestId.trim().slice(0, 120)
    : undefined
  if (clientRequestId) {
    const existingSubmission = await TaskSubmission.findOne({ clientRequestId, worker: worker._id })
    if (existingSubmission) {
      const existingTask = await CleaningTask.findById(existingSubmission.task)
      return { task: existingTask, submission: existingSubmission, duplicate: true }
    }
  }

  const stageRaw = typeof body.stage === 'string' ? body.stage.trim().toLowerCase() : 'after'
  if (!['before', 'during', 'after'].includes(stageRaw)) {
    return failure(400, 'Choose a valid evidence stage: before, during, or after.')
  }
  const stage = stageRaw

  const task = await CleaningTask.findOne({
    _id: taskId,
    assignedWorker: worker._id,
    status: { $in: ['in-progress', 'pending-verification'] },
    resourceVerifiedAt: { $exists: true },
    startedAt: { $exists: true },
  }).populate('resource', 'resourceId')
  if (!task) return failure(404, 'In-progress task not found in your worker assignments.')
  const isComplaintTask = Boolean(task.complaint)
  if ((isComplaintTask ? beforeFiles.length > 2 : beforeFiles.length < 1 || beforeFiles.length > 2)
    || afterFiles.length < 1 || afterFiles.length > 2) {
    return failure(400, isComplaintTask
      ? 'Upload one or two evidence photos for this task.'
      : 'Upload one or two before-cleaning photos and one or two after-cleaning photos.')
  }
  if (![...beforeFiles, ...afterFiles].every(isSupportedImage)) {
    return failure(400, 'Photo contents must be valid JPEG, PNG, or WebP images.')
  }

  const attempt = await TaskSubmission.countDocuments({ task: task._id }) + 1
  const submissionId = new mongoose.Types.ObjectId()
  const storedPaths = []
  const toPhotoDocuments = async (photos, photoStage) => Promise.all(photos.map(async (file) => {
    const filename = `${randomUUID()}${imageExtension(file.mimetype)}`
    const diskPath = path.join(cleaningUploadsDirectory, filename)
    await writeFile(diskPath, file.buffer, { flag: 'wx' })
    storedPaths.push(diskPath)
    return {
      filename,
      path: photoPath(submissionId, filename),
      mimeType: file.mimetype,
      size: file.size,
      stage: photoStage,
    }
  }))

  let submission
  let updatedTask
  try {
    await mkdir(cleaningUploadsDirectory, { recursive: true })
    const beforePhotos = await toPhotoDocuments(beforeFiles, 'before')
    const afterPhotos = await toPhotoDocuments(afterFiles, stage)
    const uploadedAt = new Date()
    const parsedActionAt = body.actionAt ? new Date(body.actionAt) : null
    const actionAt = parsedActionAt && !Number.isNaN(parsedActionAt.getTime()) ? parsedActionAt : uploadedAt
    submission = await TaskSubmission.create({
      _id: submissionId,
      task: task._id,
      resource: task.resource,
      worker: worker._id,
      attempt,
      startedAt: task.startedAt,
      resourceVerifiedAt: task.resourceVerifiedAt,
      qrResourceId: task.resource.resourceId,
      submittedAt: uploadedAt,
      clientRequestId,
      actionAt,
      uploadedAt,
      checklist,
      beforePhotos,
      afterPhotos,
      stage,
      hygieneScore,
      remarks,
      status: 'pending-verification',
    })
    const taskUpdate = isComplaintTask
      ? { $set: { status: 'pending-verification', latestSubmission: submission._id } }
      : { $set: { status: 'pending-verification', latestSubmission: submission._id }, $unset: { resourceVerifiedAt: 1 } }
    updatedTask = await CleaningTask.findOneAndUpdate(
      { _id: task._id, assignedWorker: worker._id, status: { $in: ['in-progress', 'pending-verification'] }, startedAt: task.startedAt },
      taskUpdate,
      { returnDocument: 'after', runValidators: true },
    )
    if (!updatedTask) throw workflowError(409, 'This cleaning task changed while the evidence was being submitted. Refresh and try again.')
    await recordAuditEvent({
      actor: worker,
      action: 'task-photos-uploaded',
      resource: task.resource,
      task: task._id,
      submission: submission._id,
      details: { attempt, beforePhotoCount: submission.beforePhotos.length, afterPhotoCount: submission.afterPhotos.length },
    })
    await recordAuditEvent({
      actor: worker,
      action: 'task-submitted',
      resource: task.resource,
      task: task._id,
      submission: submission._id,
      details: { attempt },
    })
  } catch (error) {
    try {
      if (updatedTask) {
        const rollback = { $set: { status: 'in-progress', resourceVerifiedAt: task.resourceVerifiedAt } }
        if (task.latestSubmission) rollback.$set.latestSubmission = task.latestSubmission
        else rollback.$unset = { latestSubmission: 1 }
        await CleaningTask.updateOne(
          { _id: updatedTask._id, status: 'pending-verification', latestSubmission: submission?._id },
          rollback,
        )
      }
      if (submission) {
        await AuditEvent.deleteMany({ submission: submission._id })
        await TaskSubmission.deleteOne({ _id: submission._id })
      }
      await removeStoredFiles(storedPaths)
    } catch (cleanupError) {
      console.error('Unable to remove incomplete cleaning uploads.', cleanupError)
    }
    throw error
  }

  const supervisors = await User.find({ role: 'supervisor', status: 'active' }).select('_id').lean()
  const recipients = [updatedTask.assignedContractor, ...supervisors.map((supervisor) => supervisor._id)]
  await notifyRecipients(
    recipients,
    updatedTask,
    'task-submitted',
    `${worker.fullName} submitted cleaning evidence for verification.`,
    submission.attempt,
  )
  return { task: updatedTask, submission }
}

export async function requestTaskReclean({ taskId, contractorId, reason }) {
  if (!mongoose.isValidObjectId(taskId)) return failure(400, 'Cleaning task ID is invalid.')
  const cleanReason = typeof reason === 'string' ? reason.trim() : ''
  if (cleanReason.length < 5 || cleanReason.length > 500) {
    return failure(400, 'Re-cleaning reason must be between 5 and 500 characters.')
  }
  const task = await CleaningTask.findOne({
    _id: taskId,
    assignedContractor: contractorId,
    status: 'pending-verification',
  }).populate('latestSubmission')
  if (!task?.latestSubmission) return failure(404, 'Task awaiting verification not found in your contractor assignments.')

  const updatedTask = await CleaningTask.findOneAndUpdate(
    { _id: task._id, assignedContractor: contractorId, status: 'pending-verification', latestSubmission: task.latestSubmission._id },
    { $set: { status: 're-clean-required' }, $unset: { resourceVerifiedAt: 1 } },
    { returnDocument: 'after', runValidators: true },
  )
  if (!updatedTask) return failure(409, 'This task was reviewed by someone else. Refresh and try again.')
  const submission = await TaskSubmission.findOneAndUpdate(
    { _id: task.latestSubmission._id, status: 'pending-verification' },
    {
      $set: {
        status: 're-clean-requested',
        reCleanReason: cleanReason,
        reCleanRequestedBy: contractorId,
        reCleanRequestedAt: new Date(),
      },
    },
    { returnDocument: 'after', runValidators: true },
  )
  if (!submission) {
    await CleaningTask.updateOne(
      { _id: updatedTask._id, status: 're-clean-required', latestSubmission: task.latestSubmission._id },
      { $set: { status: 'pending-verification' } },
    )
    return failure(409, 'The latest cleaning submission has already been reviewed.')
  }
  try {
    await recordAuditEvent({
      actor: { _id: contractorId, role: 'contractor' },
      action: 'task-reclean-requested',
      resource: task.resource,
      task: task._id,
      submission: submission._id,
      details: { attempt: submission.attempt, message: cleanReason },
    })
  } catch (error) {
    await TaskSubmission.updateOne(
      { _id: submission._id, status: 're-clean-requested', reCleanRequestedAt: submission.reCleanRequestedAt },
      { $set: { status: 'pending-verification' }, $unset: { reCleanReason: 1, reCleanRequestedBy: 1, reCleanRequestedAt: 1 } },
    )
    await CleaningTask.updateOne(
      { _id: updatedTask._id, status: 're-clean-required', latestSubmission: task.latestSubmission._id },
      { $set: { status: 'pending-verification' } },
    )
    throw error
  }
  await notifyRecipients(
    [task.assignedWorker],
    updatedTask,
    're-clean-requested',
    `Re-cleaning requested: ${cleanReason}`,
    submission.attempt,
  )
  return { task: updatedTask, submission }
}

export async function verifyCleaningSubmission({ taskId, supervisor }) {
  if (!mongoose.isValidObjectId(taskId)) return failure(400, 'Cleaning task ID is invalid.')
  const task = await CleaningTask.findOne({
    _id: taskId,
    status: 'pending-verification',
  }).populate('latestSubmission')
  if (!task?.latestSubmission || task.latestSubmission.status !== 'pending-verification') {
    return failure(404, 'Task awaiting supervisor verification was not found.')
  }
  if (!await supervisorCanAccessResource(supervisor, task.resource)) return failure(403, 'This task is outside your assigned campus areas.')

  const verifiedAt = new Date()
  const completedTask = await CleaningTask.findOneAndUpdate(
    { _id: task._id, status: 'pending-verification', latestSubmission: task.latestSubmission._id },
    { $set: { status: 'completed', completedAt: verifiedAt } },
    { returnDocument: 'after', runValidators: true },
  )
  if (!completedTask) return failure(409, 'This task was verified by someone else. Refresh and try again.')

  let record
  let submission
  let auditEvent
  try {
    record = await CleaningRecord.create({
      task: completedTask._id,
      submission: task.latestSubmission._id,
      resource: task.resource,
      performedBy: task.latestSubmission.worker,
      completedAt: task.latestSubmission.submittedAt,
      hygieneScore: task.latestSubmission.hygieneScore,
      notes: task.latestSubmission.remarks,
      verifiedBy: supervisor._id,
      verifiedAt,
    })
    submission = await TaskSubmission.findOneAndUpdate(
      { _id: task.latestSubmission._id, status: 'pending-verification' },
      { $set: { status: 'verified', verifiedBy: supervisor._id, verifiedAt } },
      { returnDocument: 'after', runValidators: true },
    )
    if (!submission) throw workflowError(409, 'The latest cleaning submission has already been reviewed.')
    auditEvent = await recordAuditEvent({
      actor: supervisor,
      action: 'task-approved',
      resource: task.resource,
      task: completedTask._id,
      submission: submission._id,
      details: { attempt: submission.attempt },
    })
  } catch (error) {
    if (record) await CleaningRecord.deleteOne({ _id: record._id })
    if (submission) {
      await TaskSubmission.updateOne(
        { _id: submission._id, status: 'verified', verifiedAt },
        { $set: { status: 'pending-verification' }, $unset: { verifiedBy: 1, verifiedAt: 1 } },
      )
    }
    await CleaningTask.updateOne(
      { _id: completedTask._id, status: 'completed', completedAt: verifiedAt },
      { $set: { status: 'pending-verification' }, $unset: { completedAt: 1 } },
    )
    if (auditEvent) await AuditEvent.deleteOne({ _id: auditEvent._id })
    throw error
  }

  await notifyRecipients(
    [task.latestSubmission.worker, completedTask.assignedContractor],
    completedTask,
    'task-verified',
    `Cleaning verified by ${supervisor.fullName}.`,
    submission.attempt,
  )
  await syncComplaintFromCleaningTask({
    task: completedTask,
    status: 'resolved',
    actor: supervisor,
    kind: 'status',
    message: 'A supervisor approved the worker’s after-cleaning evidence. The complaint is ready for reporter confirmation.',
  })
  return { task: completedTask, submission, record }
}

export async function reviewCleaningSubmission({ taskId, supervisor, action, reason }) {
  if (action === 'approve') return verifyCleaningSubmission({ taskId, supervisor })
  if (!['reject', 'reclean'].includes(action)) return failure(400, 'Choose approve, reject, or reclean.')
  if (!mongoose.isValidObjectId(taskId)) return failure(400, 'Cleaning task ID is invalid.')
  const cleanReason = typeof reason === 'string' ? reason.trim() : ''
  if (cleanReason.length < 5 || cleanReason.length > 500) {
    return failure(400, 'A review reason must be between 5 and 500 characters.')
  }
  const task = await CleaningTask.findOne({ _id: taskId, status: 'pending-verification' }).populate('latestSubmission')
  if (!task?.latestSubmission || task.latestSubmission.status !== 'pending-verification') {
    return failure(404, 'Task awaiting supervisor verification was not found.')
  }
  if (!await supervisorCanAccessResource(supervisor, task.resource)) return failure(403, 'This task is outside your assigned campus areas.')

  const reviewedAt = new Date()
  const taskAfterReview = await CleaningTask.findOneAndUpdate(
    { _id: task._id, status: 'pending-verification', latestSubmission: task.latestSubmission._id },
    { $set: { status: 're-clean-required' }, $unset: { completedAt: 1, resourceVerifiedAt: 1 } },
    { returnDocument: 'after', runValidators: true },
  )
  if (!taskAfterReview) return failure(409, 'This task was reviewed by someone else. Refresh and try again.')
  const submissionUpdate = action === 'reject'
    ? {
        $set: { status: 'rejected', rejectionReason: cleanReason, rejectedBy: supervisor._id, rejectedAt: reviewedAt },
      }
    : {
        $set: {
          status: 're-clean-requested',
          reCleanReason: cleanReason,
          reCleanRequestedBy: supervisor._id,
          reCleanRequestedAt: reviewedAt,
        },
      }
  const submission = await TaskSubmission.findOneAndUpdate(
    { _id: task.latestSubmission._id, status: 'pending-verification' },
    submissionUpdate,
    { returnDocument: 'after', runValidators: true },
  )
  if (!submission) {
    await CleaningTask.updateOne(
      { _id: taskAfterReview._id, status: 're-clean-required', latestSubmission: task.latestSubmission._id },
      { $set: { status: 'pending-verification' } },
    )
    return failure(409, 'The latest cleaning submission has already been reviewed.')
  }

  try {
    await recordAuditEvent({
      actor: supervisor,
      action: action === 'reject' ? 'task-rejected' : 'task-reclean-requested',
      resource: task.resource,
      task: task._id,
      submission: submission._id,
      details: { attempt: submission.attempt, message: cleanReason },
    })
  } catch (error) {
    const revertSubmission = action === 'reject'
      ? {
          $set: { status: 'pending-verification' },
          $unset: { rejectionReason: 1, rejectedBy: 1, rejectedAt: 1 },
        }
      : {
          $set: { status: 'pending-verification' },
          $unset: { reCleanReason: 1, reCleanRequestedBy: 1, reCleanRequestedAt: 1 },
        }
    await TaskSubmission.updateOne(
      { _id: submission._id, status: submission.status },
      revertSubmission,
    )
    await CleaningTask.updateOne(
      { _id: taskAfterReview._id, status: 're-clean-required', latestSubmission: task.latestSubmission._id },
      { $set: { status: 'pending-verification' } },
    )
    throw error
  }
  await notifyRecipients(
    [task.assignedWorker, task.assignedContractor],
    taskAfterReview,
    're-clean-requested',
    `${action === 'reject' ? 'Cleaning rejected' : 'Re-cleaning requested'} by ${supervisor.fullName}: ${cleanReason}`,
    submission.attempt,
  )
  if (action === 'reject') {
    await syncComplaintFromCleaningTask({
      task: taskAfterReview,
      status: 'assigned',
      actor: supervisor,
      kind: 'rejected',
      message: `Worker evidence was rejected: ${cleanReason}`,
    })
  }
  return { task: taskAfterReview, submission }
}

export async function getAuthorizedTaskPhoto({ submissionId, filename, user }) {
  if (!mongoose.isValidObjectId(submissionId)) return failure(400, 'Cleaning submission ID is invalid.')
  const submission = await TaskSubmission.findById(submissionId).select('task worker beforePhotos afterPhotos')
  if (!submission) return failure(404, 'Cleaning evidence was not found.')
  const photo = [...submission.beforePhotos, ...submission.afterPhotos].find((item) => item.filename === filename)
  if (!photo) return failure(404, 'Cleaning photo was not found.')

  const task = await CleaningTask.findById(submission.task).select('assignedContractor assignedWorker resource')
  if (user.role === 'supervisor' && !await supervisorCanAccessResource(user, task?.resource)) {
    return failure(404, 'Cleaning evidence was not found.')
  }
  const hasAccess = user.role === 'admin'
    || user.role === 'supervisor'
    || (user.role === 'worker' && task?.assignedWorker?.toString() === user._id.toString() && submission.worker.toString() === user._id.toString())
    || (user.role === 'contractor' && task?.assignedContractor?.toString() === user._id.toString())
  if (!hasAccess) return failure(404, 'Cleaning evidence was not found.')
  return { photo }
}

export async function getTaskDashboard(user) {
  const now = new Date()
  const todayStart = new Date(now)
  todayStart.setHours(0, 0, 0, 0)
  const tomorrowStart = new Date(todayStart)
  tomorrowStart.setDate(tomorrowStart.getDate() + 1)

  if (user.role === 'worker') {
    const filter = { assignedWorker: user._id }
    const [todayAssigned, pendingCleaning, completedCleaning, overdueTasks, recentHistory, unreadNotifications] = await Promise.all([
      CleaningTask.countDocuments({ ...filter, status: { $ne: 'cancelled' }, scheduledAt: { $gte: todayStart, $lt: tomorrowStart } }),
      CleaningTask.countDocuments({ ...filter, status: { $in: ['scheduled', 'pending', 'in-progress', 're-clean-required'] } }),
      CleaningTask.countDocuments({ ...filter, status: 'completed' }),
      CleaningTask.countDocuments({ ...filter, status: { $in: ['scheduled', 'pending', 'in-progress', 're-clean-required'] }, scheduledAt: { $lt: now } }),
      TaskSubmission.find({ worker: user._id })
        .populate('task', 'title status scheduledAt')
        .populate('resource', 'name resourceId')
        .sort({ submittedAt: -1 })
        .limit(5)
        .lean(),
      TaskNotification.countDocuments({ recipient: user._id, readAt: { $exists: false } }),
    ])
    return {
      role: 'worker',
      summary: { todayAssigned, pendingCleaning, completedCleaning, overdueTasks, unreadNotifications },
      recentHistory,
    }
  }

  if (user.role === 'supervisor') {
    const [supervisor, resourceIds] = await Promise.all([
      User.findById(user._id).populate('assignedAreas', 'name resourceId type').lean(),
      supervisorResourceIds(user),
    ])
    const scopedResourceIds = resourceIds?.map((id) => new mongoose.Types.ObjectId(id))
    const taskFilter = scopedResourceIds ? { resource: { $in: scopedResourceIds } } : {}
    const complaintFilter = {
      ...taskFilter,
      status: { $in: ['open', 'assigned', 'in-progress'] },
      linkedComplaint: null,
    }
    const [pendingVerification, completedTasks, rejectedTasks, openComplaints, overdueComplaints, workerIds] = await Promise.all([
      CleaningTask.countDocuments({ ...taskFilter, status: 'pending-verification' }),
      CleaningTask.countDocuments({ ...taskFilter, status: 'completed' }),
      CleaningTask.aggregate([
        { $match: { ...taskFilter, status: 're-clean-required', latestSubmission: { $exists: true } } },
        { $lookup: { from: TaskSubmission.collection.name, localField: 'latestSubmission', foreignField: '_id', as: 'submission' } },
        { $match: { 'submission.status': 'rejected' } },
        { $count: 'count' },
      ]).then(([row]) => row?.count ?? 0),
      Complaint.countDocuments(complaintFilter),
      Complaint.countDocuments({ ...complaintFilter, resolutionDueAt: { $lt: now } }),
      CleaningTask.distinct('assignedWorker', { ...taskFilter, assignedWorker: { $exists: true } }),
    ])
    const [workers, taskPerformance, hygienePerformance, reCleanCounts, recentAudit] = await Promise.all([
      User.find({ _id: { $in: workerIds }, role: 'worker' }).select('fullName email employeeId status contractor').sort({ fullName: 1 }).lean(),
      workerIds.length ? CleaningTask.aggregate([
        { $match: { ...taskFilter, assignedWorker: { $in: workerIds } } },
        { $group: {
          _id: '$assignedWorker',
          total: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
        } },
      ]) : [],
      workerIds.length ? CleaningRecord.aggregate([
        { $match: { ...(scopedResourceIds ? { resource: { $in: scopedResourceIds } } : {}), performedBy: { $in: workerIds }, hygieneScore: { $type: 'number' } } },
        { $group: { _id: '$performedBy', average: { $avg: '$hygieneScore' }, verified: { $sum: 1 } } },
      ]) : [],
      workerIds.length ? TaskSubmission.aggregate([
        { $match: { ...(scopedResourceIds ? { resource: { $in: scopedResourceIds } } : {}), worker: { $in: workerIds }, status: { $in: ['re-clean-requested', 'rejected'] } } },
        { $group: { _id: '$worker', count: { $sum: 1 } } },
      ]) : [],
      AuditEvent.find(resourceIds ? { resource: { $in: resourceIds } } : {})
        .populate('actor', 'fullName role')
        .populate('resource', 'name resourceId')
        .populate('task', 'title')
        .populate('complaint', 'title')
        .sort({ occurredAt: -1 })
        .limit(10)
        .lean(),
    ])
    const byWorker = (rows) => new Map(rows.map((row) => [row._id.toString(), row]))
    const taskStats = byWorker(taskPerformance)
    const hygieneStats = byWorker(hygienePerformance)
    const reCleanStats = byWorker(reCleanCounts)
    const workerPerformance = workers.map((worker) => {
      const tasks = taskStats.get(worker._id.toString())
      const hygiene = hygieneStats.get(worker._id.toString())
      const total = tasks?.total ?? 0
      const completed = tasks?.completed ?? 0
      const rejections = reCleanStats.get(worker._id.toString()) ?? 0
      const onTimeRate = total > 0 ? (completed / total) * 100 : null
      const firstTimeRate = (completed + rejections) > 0 ? (completed / (completed + rejections)) * 100 : null
      const avgRating = hygiene?.average == null ? null : Math.round(hygiene.average * 10) / 10
      const staffScore = calculateStaffScore({
        onTimeRate,
        firstTimeApprovalRate: firstTimeRate,
        averageRating: avgRating,
      })
      return {
        ...worker,
        taskCount: total,
        completedTasks: completed,
        averageHygieneScore: avgRating,
        verifiedCleanings: hygiene?.verified ?? 0,
        rejectionsAndRecleans: rejections,
        staffScore,
      }
    })
    return {
      role: 'supervisor',
      summary: { pendingVerification, completedTasks, rejectedTasks, openComplaints, overdueComplaints },
      assignedAreas: supervisor?.assignedAreas ?? [],
      workerPerformance,
      recentAudit,
    }
  }

  if (user.role !== 'contractor') return failure(403, 'A worker or contractor account is required.')

  const contractor = await User.findById(user._id).populate('assignedAreas', 'name resourceId type').lean()
  const workers = await User.find({ contractor: user._id, role: 'worker', status: { $ne: 'rejected' } })
    .select('fullName email employeeId status')
    .sort({ fullName: 1 })
    .lean()
  const workerIds = workers.map((worker) => worker._id)
  const [taskGroups, hygieneGroups, reCleanGroups, activeTasks, completedTasks, pendingVerification, overdueTasks] = await Promise.all([
    workerIds.length ? CleaningTask.aggregate([
      { $match: { assignedWorker: { $in: workerIds } } },
      {
        $group: {
          _id: '$assignedWorker',
          total: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
          active: {
            $sum: {
              $cond: [
                { $in: ['$status', ['scheduled', 'pending', 'in-progress', 'pending-verification', 're-clean-required']] },
                1,
                0,
              ],
            },
          },
        },
      },
    ]) : [],
    workerIds.length ? CleaningRecord.aggregate([
      { $match: { performedBy: { $in: workerIds }, hygieneScore: { $type: 'number' } } },
      { $group: { _id: '$performedBy', average: { $avg: '$hygieneScore' }, verified: { $sum: 1 } } },
    ]) : [],
    workerIds.length ? TaskSubmission.aggregate([
      { $match: { worker: { $in: workerIds }, status: { $in: ['re-clean-requested', 'rejected'] } } },
      { $group: { _id: '$worker', count: { $sum: 1 } } },
    ]) : [],
    CleaningTask.countDocuments({ assignedContractor: user._id, status: { $in: ['scheduled', 'pending', 'in-progress', 're-clean-required'] } }),
    CleaningTask.countDocuments({ assignedContractor: user._id, status: 'completed' }),
    CleaningTask.countDocuments({ assignedContractor: user._id, status: 'pending-verification' }),
    CleaningTask.countDocuments({ assignedContractor: user._id, status: { $in: ['scheduled', 'pending', 'in-progress', 're-clean-required'] }, scheduledAt: { $lt: now } }),
  ])
  const taskStats = new Map(taskGroups.map((row) => [row._id.toString(), row]))
  const hygieneStats = new Map(hygieneGroups.map((row) => [row._id.toString(), row]))
  const reCleanStats = new Map(reCleanGroups.map((row) => [row._id.toString(), row.count]))
  const team = workers.map((worker) => {
    const tasks = taskStats.get(worker._id.toString())
    const hygiene = hygieneStats.get(worker._id.toString())
    const total = tasks?.total ?? 0
    const completed = tasks?.completed ?? 0
    const reCleans = reCleanStats.get(worker._id.toString()) ?? 0
    const onTimeRate = total > 0 ? (completed / total) * 100 : null
    const firstTimeRate = (completed + reCleans) > 0 ? (completed / (completed + reCleans)) * 100 : null
    const avgRating = hygiene?.average == null ? null : Math.round(hygiene.average * 10) / 10
    const staffScore = calculateStaffScore({
      onTimeRate,
      firstTimeApprovalRate: firstTimeRate,
      averageRating: avgRating,
    })
    return {
      ...worker,
      taskCount: total,
      completedTasks: completed,
      activeTasks: tasks?.active ?? 0,
      averageHygieneScore: avgRating,
      verifiedCleanings: hygiene?.verified ?? 0,
      reCleanRequests: reCleans,
      staffScore,
    }
  })
  const verifiedPerformance = await CleaningRecord.aggregate([
    { $match: { performedBy: { $in: workerIds }, hygieneScore: { $type: 'number' } } },
    { $group: { _id: null, averageHygieneScore: { $avg: '$hygieneScore' }, verifiedCleanings: { $sum: 1 } } },
  ])

  return {
    role: 'contractor',
    summary: {
      totalWorkers: workers.length,
      activeWorkers: workers.filter((worker) => worker.status === 'active').length,
      activeTasks,
      completedTasks,
      pendingVerification,
      overdueTasks,
      averageHygieneScore: verifiedPerformance[0]?.averageHygieneScore == null
        ? null
        : Math.round(verifiedPerformance[0].averageHygieneScore * 10) / 10,
      verifiedCleanings: verifiedPerformance[0]?.verifiedCleanings ?? 0,
    },
    assignedAreas: contractor?.assignedAreas ?? [],
    workers: team,
  }
}
