import crypto from 'node:crypto'
import mongoose from 'mongoose'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import CampusResource from '../models/CampusResource.js'
import CleaningRecord from '../models/CleaningRecord.js'
import AuditEvent from '../models/AuditEvent.js'
import Complaint, { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES } from '../models/Complaint.js'
import ComplaintNotification from '../models/ComplaintNotification.js'
import ComplaintPolicy from '../models/ComplaintPolicy.js'
import CleaningTask from '../models/CleaningTask.js'
import Post from '../models/Post.js'
import TaskSubmission from '../models/TaskSubmission.js'
import User from '../models/User.js'
import { storeUploadedPostPhotos } from './postController.js'
import { recordAuditEvent } from '../utils/auditEvents.js'
import { contractorCoversResource } from '../utils/contractorAssignments.js'
import { notifyTaskAssignment } from '../utils/taskNotifications.js'
import {
  DEFAULT_RESOLUTION_HOURS,
  escalateRepeatedComplaint,
  findPotentialDuplicates,
  getComplaintPolicy,
  notifyActiveSupervisors,
  notifyComplaintUsers,
  policyResponse,
  propagateLinkedComplaintUpdate,
} from '../services/complaintWorkflow.js'
import { supervisorCanAccessResource, supervisorResourceIds } from '../utils/supervisorResourceScope.js'
import {
  complaintPhotoPath,
  complaintUploadsDirectory,
  isSafeComplaintPhotoFilename,
  isSupportedComplaintImage,
} from '../utils/complaintUploads.js'
import { cleaningUploadsDirectory, isSafePhotoFilename } from '../utils/cleaningUploads.js'
import { extractResourceId } from '../utils/resourceQr.js'

const staffRoles = ['admin', 'supervisor']
const reportRoles = ['student', 'faculty']
const taskRoles = ['contractor', 'worker']
const openStatuses = ['open', 'assigned', 'in-progress']
const categoryTitles = {
  'dirty-floor': 'Dirty floor',
  'dirty-washroom': 'Dirty washroom',
  'water-leakage': 'Water leakage',
  'overflowing-dustbin': 'Overflowing dustbin',
  'bad-smell': 'Bad smell',
  'unclean-classroom': 'Unclean classroom',
  'broken-sanitation-facilities': 'Broken sanitation facilities',
  'other-hygiene-issues': 'Other hygiene issue',
}
const imageExtensions = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }

function pagination(query) {
  const page = Number.parseInt(query.page ?? '1', 10)
  const limit = Number.parseInt(query.limit ?? '20', 10)
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) return null
  return { page, limit }
}

async function complaintFilter(user) {
  if (reportRoles.includes(user.role)) return { reporter: user._id }
  if (user.role === 'supervisor') {
    const resourceIds = await supervisorResourceIds(user)
    if (resourceIds) return { resource: { $in: resourceIds.map((id) => new mongoose.Types.ObjectId(id)) } }
  }
  if (taskRoles.includes(user.role)) {
    const assignmentField = user.role === 'contractor' ? 'assignedContractor' : 'assignedWorker'
    const complaintIds = await CleaningTask.distinct('complaint', {
      [assignmentField]: user._id,
      complaint: { $exists: true },
    })
    return { _id: { $in: complaintIds } }
  }
  return {}
}

function canViewComplaint(user, complaint) {
  return staffRoles.includes(user.role) || complaint.reporter?._id?.toString() === user._id.toString()
}

function canManageComplaint(user, complaint) {
  if (user.role === 'admin') return true
  return user.role === 'supervisor'
    && (!complaint.assignedSupervisor || complaint.assignedSupervisor._id?.toString() === user._id.toString())
}

function complaintPopulate(query) {
  return query
    .select('+endorsedBy')
    .populate('reporter', 'fullName role')
    .populate('resource', 'name resourceId type')
    .populate('assignedSupervisor', 'fullName email role')
    .populate('assignedContractor', 'fullName email role')
    .populate('reviewedBy', 'fullName role')
    .populate({
      path: 'linkedComplaint',
      select: 'title category status',
      populate: {
        path: 'linkedTask',
        select: 'complaint title status scheduledAt assignedContractor assignedWorker latestSubmission',
        populate: [
          { path: 'assignedContractor', select: 'fullName role' },
          { path: 'assignedWorker', select: 'fullName role' },
          { path: 'latestSubmission' },
        ],
      },
    })
    .populate('updates.actor', 'fullName role')
    .populate('escalationHistory.actor', 'fullName role')
    .populate({
      path: 'linkedTask',
      select: 'complaint title status scheduledAt assignedContractor assignedWorker latestSubmission',
      populate: [
        { path: 'assignedContractor', select: 'fullName role' },
        { path: 'assignedWorker', select: 'fullName role' },
        { path: 'latestSubmission' },
      ],
    })
}

function serializeComplaint(complaint, user) {
  const value = typeof complaint.toObject === 'function' ? complaint.toObject({ virtuals: true }) : complaint
  const { endorsedBy = [], ...publicValue } = value
  if (!publicValue.linkedTask && publicValue.linkedComplaint?.linkedTask) {
    publicValue.linkedTask = publicValue.linkedComplaint.linkedTask
  }
  const latestSubmission = publicValue.linkedTask?.latestSubmission
  if (latestSubmission) {
    latestSubmission.afterPhotos = (latestSubmission.afterPhotos || []).map((photo) => ({
      ...photo,
      path: `/complaints/${value._id}/submissions/${latestSubmission._id}/photos/${photo.filename}`,
    }))
  }
  return {
    ...publicValue,
    photos: (value.photos || []).map((photo) => ({
      ...photo,
      url: complaintPhotoPath(value._id, photo.filename),
    })),
    endorsementCount: value.endorsementCount ?? endorsedBy.length,
    hasEndorsed: endorsedBy.some((id) => id.toString() === user?._id?.toString()),
    isOverdue: !value.linkedComplaint && openStatuses.includes(value.status) && value.resolutionDueAt < new Date(),
  }
}

function invalidId(value) {
  return !mongoose.isValidObjectId(value)
}

function resolutionHours(policy, category) {
  return policy.resolutionHours.get(category) ?? DEFAULT_RESOLUTION_HOURS
}

function dueAtAfter(hours, date = new Date()) {
  return new Date(date.getTime() + hours * 60 * 60 * 1000)
}

function validMessage(value, { min = 5, max = 500 } = {}) {
  return typeof value === 'string' && value.trim().length >= min && value.trim().length <= max
}

async function getVisibleComplaint(id, user) {
  if (invalidId(id)) return { error: { status: 400, message: 'Choose a valid complaint.' } }
  const complaint = await complaintPopulate(Complaint.findById(id))
  if (!complaint) return { error: { status: 404, message: 'Complaint not found.' } }
  const assignmentField = user.role === 'contractor' ? 'assignedContractor' : 'assignedWorker'
  const hasAssignedTask = taskRoles.includes(user.role) && await CleaningTask.exists({
    complaint: complaint.linkedComplaint || complaint._id,
    [assignmentField]: user._id,
  })
  if (!canViewComplaint(user, complaint) && !hasAssignedTask) {
    return { error: { status: 404, message: 'Complaint not found.' } }
  }
  if (user.role === 'supervisor'
    && !await supervisorCanAccessResource(user, complaint.resource?._id ?? complaint.resource)) {
    return { error: { status: 404, message: 'Complaint not found.' } }
  }
  return { complaint }
}

async function getManageableComplaint(id, user) {
  const result = await getVisibleComplaint(id, user)
  if (result.error) return result
  if (!staffRoles.includes(user.role) || !canManageComplaint(user, result.complaint)) {
    return { error: { status: 403, message: 'This complaint is assigned to another supervisor.' } }
  }
  return result
}

async function buildResourceDetails(resource) {
  const location = { building: null, block: null, floor: null, room: null }
  let current = resource
  while (current) {
    if (current.type === 'building') location.building = current.name
    else if (current.type === 'block') location.block = current.name
    else if (current.type === 'floor') location.floor = current.name
    else location.room = current.name
    current = current.parent
      ? await CampusResource.findById(current.parent).select('name type parent').lean()
      : null
  }
  const latestCleaning = await CleaningRecord.findOne({ resource: resource._id })
    .sort({ completedAt: -1 })
    .select('completedAt')
    .lean()
  return {
    _id: resource._id,
    name: resource.name,
    resourceId: resource.resourceId,
    type: resource.type,
    location,
    lastCleanedAt: latestCleaning?.completedAt || null,
  }
}

export async function listComplaintResources(req, res, next) {
  try {
    const resources = await CampusResource.find()
      .select('name resourceId type parent')
      .sort({ type: 1, name: 1 })
      .lean()
    return res.json({ status: 'ok', resources })
  } catch (error) {
    return next(error)
  }
}

export async function resolveComplaintResource(req, res, next) {
  try {
    const rawValue = typeof req.query.qrValue === 'string' && req.query.qrValue.trim()
      ? req.query.qrValue.trim()
      : typeof req.query.resourceId === 'string'
        ? req.query.resourceId.trim()
        : ''
    const resourceCode = extractResourceId(rawValue)
    if (!resourceCode) return res.status(400).json({ status: 'error', message: 'Scan a valid campus QR code or choose a place.' })
    const resource = await CampusResource.findOne({ resourceId: resourceCode }).select('name resourceId type parent').lean()
    if (!resource) return res.status(404).json({ status: 'error', message: 'No campus resource matches this QR code.' })
    return res.json({ status: 'ok', resource: await buildResourceDetails(resource) })
  } catch (error) {
    return next(error)
  }
}

export async function listActiveResourceComplaints(req, res, next) {
  try {
    const rawValue = typeof req.query.resourceId === 'string' ? req.query.resourceId.trim() : ''
    const resourceCode = extractResourceId(rawValue)
    if (!resourceCode) {
      return res.status(400).json({ status: 'error', message: 'Provide a valid resource code.' })
    }
    const resource = await CampusResource.findOne({ resourceId: resourceCode }).select('_id name resourceId type').lean()
    if (!resource) {
      return res.status(404).json({ status: 'error', message: 'No campus resource matches this code.' })
    }
    const activeComplaints = await Complaint.find({
      resource: resource._id,
      status: { $in: openStatuses },
      approvalStatus: { $ne: 'rejected' },
      linkedComplaint: null,
    })
      .select('title category description status photos createdAt endorsementCount reporter +endorsedBy')
      .sort({ endorsementCount: -1, createdAt: -1 })
      .limit(25)
      .lean()
    return res.json({
      status: 'ok',
      resource,
      complaints: activeComplaints.map((complaint) => ({
        _id: complaint._id,
        title: complaint.title,
        category: complaint.category,
        description: complaint.description,
        status: complaint.status,
        createdAt: complaint.createdAt,
        endorsementCount: complaint.endorsementCount ?? complaint.endorsedBy?.length ?? 0,
        hasEndorsed: complaint.endorsedBy?.some((id) => id.toString() === req.user._id.toString()) || false,
        isOwnReport: complaint.reporter?.toString() === req.user._id.toString(),
        photos: (complaint.photos || []).map((photo) => ({
          ...photo,
          url: complaintPhotoPath(complaint._id, photo.filename),
        })),
      })),
    })
  } catch (error) {
    return next(error)
  }
}

export async function listEndorsementCandidates(req, res, next) {
  try {
    if (!reportRoles.includes(req.user.role)) return res.status(403).json({ status: 'error', message: 'Only students and faculty can support an open complaint.' })
    const resourceId = typeof req.query.resourceId === 'string' ? req.query.resourceId.trim() : ''
    const category = typeof req.query.category === 'string' ? req.query.category : ''
    if (!resourceId || !COMPLAINT_CATEGORIES.includes(category)) {
      return res.status(400).json({ status: 'error', message: 'Choose a campus resource and complaint category.' })
    }
    const resource = await CampusResource.findOne({ resourceId }).select('_id')
    if (!resource) return res.status(404).json({ status: 'error', message: 'No campus resource matches this code.' })
    const candidates = await Complaint.find({
      resource: resource._id,
      category,
      status: 'open',
      linkedComplaint: null,
      reporter: { $ne: req.user._id },
    })
      .select('title category createdAt endorsementCount +endorsedBy')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean()
    return res.json({
      status: 'ok',
      complaints: candidates.map((complaint) => ({
        _id: complaint._id,
        title: complaint.title,
        category: complaint.category,
        createdAt: complaint.createdAt,
        endorsementCount: complaint.endorsementCount ?? complaint.endorsedBy?.length ?? 0,
        hasEndorsed: complaint.endorsedBy?.some((id) => id.toString() === req.user._id.toString()) || false,
      })),
    })
  } catch (error) {
    return next(error)
  }
}

export async function listComplaints(req, res, next) {
  try {
    const pageData = pagination(req.query)
    if (!pageData) return res.status(400).json({ status: 'error', message: 'Page must be positive and limit must be between 1 and 100.' })
    if (req.query.status && !COMPLAINT_STATUSES.includes(req.query.status)) {
      return res.status(400).json({ status: 'error', message: 'Choose a valid complaint status.' })
    }
    if (req.query.category && !COMPLAINT_CATEGORIES.includes(req.query.category)) {
      return res.status(400).json({ status: 'error', message: 'Choose a valid complaint category.' })
    }
    const filter = await complaintFilter(req.user)
    const operationalFilter = staffRoles.includes(req.user.role) ? { linkedComplaint: null } : {}
    if (req.query.status) filter.status = req.query.status
    if (req.query.category) filter.category = req.query.category
    if (req.query.view === 'active') {
      filter.status = { $in: openStatuses }
      filter.approvalStatus = { $ne: 'rejected' }
    } else if (req.query.view === 'resolved') {
      filter.$and = [...(filter.$and || []), { $or: [{ status: { $in: ['resolved', 'closed'] } }, { approvalStatus: 'rejected' }] }]
    }
    if (req.query.withPhotos === 'true') {
      filter['photos.0'] = { $exists: true }
    }
    if (req.query.reopened === 'true') {
      filter.reopenCount = { $gt: 0 }
    }
    if (req.query.approvalStatus && ['pending', 'approved', 'rejected'].includes(req.query.approvalStatus)) {
      filter.approvalStatus = req.query.approvalStatus
    }
    if (req.query.blockId && mongoose.isValidObjectId(req.query.blockId)) {
      const blockDoc = await CampusResource.findById(req.query.blockId).select('_id').lean()
      if (blockDoc) {
        const included = new Set([blockDoc._id.toString()])
        let frontier = [blockDoc._id.toString()]
        while (frontier.length) {
          const children = await CampusResource.find({ parent: { $in: frontier } }).select('_id').lean()
          frontier = children.map((c) => c._id.toString()).filter((id) => !included.has(id))
          frontier.forEach((id) => included.add(id))
        }
        const blockResourceIds = [...included].map((id) => new mongoose.Types.ObjectId(id))
        if (filter.resource && filter.resource.$in) {
          const existingSet = new Set(filter.resource.$in.map((id) => id.toString()))
          filter.resource = { $in: blockResourceIds.filter((id) => existingSet.has(id.toString())) }
        } else {
          filter.resource = { $in: blockResourceIds }
        }
      }
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const escaped = req.query.search.trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const regex = new RegExp(escaped, 'i')
      const matchingResources = await CampusResource.find({ $or: [{ name: regex }, { resourceId: regex }] }).select('_id').lean()
      const searchOr = [
        { title: regex },
        { description: regex },
        ...(matchingResources.length ? [{ resource: { $in: matchingResources.map((r) => r._id) } }] : []),
      ]
      filter.$and = [...(filter.$and || []), { $or: searchOr }]
    }
    if (req.query.overdue === 'true') {
      filter.status = { $in: openStatuses }
      filter.resolutionDueAt = { $lt: new Date() }
      filter.linkedComplaint = null
    }
    const sortMode = typeof req.query.sort === 'string' ? req.query.sort : 'due'
    const sortSpec = sortMode === 'newest'
      ? { createdAt: -1 }
      : sortMode === 'oldest'
        ? { createdAt: 1 }
        : sortMode === 'count'
          ? { endorsementCount: -1, createdAt: -1 }
          : { resolutionDueAt: 1, createdAt: -1 }

    const [complaints, total, statusCounts] = await Promise.all([
      complaintPopulate(Complaint.find(filter))
        .sort(sortSpec)
        .skip((pageData.page - 1) * pageData.limit)
        .limit(pageData.limit)
        .lean(),
      Complaint.countDocuments(filter),
      Complaint.aggregate([
        { $match: { ...filter, ...operationalFilter } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ])
    const counts = Object.fromEntries(statusCounts.map(({ _id, count }) => [_id, count]))
    const now = new Date()
    const overdueCount = await Complaint.countDocuments({
      ...filter,
      ...operationalFilter,
      status: { $in: openStatuses },
      resolutionDueAt: { $lt: now },
      linkedComplaint: null,
    })
    return res.json({
      status: 'ok',
      complaints: complaints.map((complaint) => serializeComplaint(complaint, req.user)),
      summary: {
        total: await Complaint.countDocuments(filter),
        open: counts.open || 0,
        assigned: counts.assigned || 0,
        inProgress: counts['in-progress'] || 0,
        resolved: counts.resolved || 0,
        closed: counts.closed || 0,
        overdue: overdueCount,
      },
      pagination: { ...pageData, total, pages: Math.ceil(total / pageData.limit) },
    })
  } catch (error) {
    return next(error)
  }
}

export async function getComplaint(req, res, next) {
  try {
    const result = await getVisibleComplaint(req.params.complaintId, req.user)
    if (result.error) return res.status(result.error.status).json({ status: 'error', message: result.error.message })
    const complaint = serializeComplaint(result.complaint, req.user)
    if (staffRoles.includes(req.user.role)) {
      complaint.potentialDuplicates = await findPotentialDuplicates(result.complaint)
    }
    return res.json({ status: 'ok', complaint })
  } catch (error) {
    return next(error)
  }
}

export async function endorseComplaint(req, res, next) {
  try {
    if (!reportRoles.includes(req.user.role)) return res.status(403).json({ status: 'error', message: 'Only students and faculty can support an open complaint.' })
    if (invalidId(req.params.complaintId)) return res.status(400).json({ status: 'error', message: 'Choose a valid complaint.' })
    const complaint = await Complaint.findOneAndUpdate(
      {
        _id: req.params.complaintId,
        status: { $in: openStatuses },
        approvalStatus: { $ne: 'rejected' },
        linkedComplaint: null,
        reporter: { $ne: req.user._id },
        endorsedBy: { $ne: req.user._id },
      },
      { $addToSet: { endorsedBy: req.user._id }, $inc: { endorsementCount: 1 } },
      { returnDocument: 'after', runValidators: true },
    ).select('endorsementCount')
    if (complaint) return res.json({ status: 'ok', endorsementCount: complaint.endorsementCount, hasEndorsed: true })
    const existing = await Complaint.exists({
      _id: req.params.complaintId,
      status: { $in: openStatuses },
      approvalStatus: { $ne: 'rejected' },
      linkedComplaint: null,
      reporter: { $ne: req.user._id },
    })
    if (!existing) return res.status(404).json({ status: 'error', message: 'Open complaint not found.' })
    return res.status(409).json({ status: 'error', message: 'You have already supported this complaint.' })
  } catch (error) {
    return next(error)
  }
}

export async function listComplaintAuditEvents(req, res, next) {
  try {
    if (!staffRoles.includes(req.user.role)) return res.status(403).json({ status: 'error', message: 'Only campus staff can view the audit trail.' })
    if (invalidId(req.params.complaintId)) return res.status(400).json({ status: 'error', message: 'Choose a valid complaint.' })
    const complaint = await Complaint.findById(req.params.complaintId).select('_id resource')
    if (!complaint) return res.status(404).json({ status: 'error', message: 'Complaint not found.' })
    if (req.user.role === 'supervisor' && !await supervisorCanAccessResource(req.user, complaint.resource)) {
      return res.status(404).json({ status: 'error', message: 'Complaint not found.' })
    }
    const events = await AuditEvent.find({ complaint: complaint._id })
      .populate('actor', 'fullName role')
      .populate('resource', 'name resourceId')
      .sort({ occurredAt: -1 })
      .limit(100)
      .lean()
    return res.json({ status: 'ok', events })
  } catch (error) {
    return next(error)
  }
}

export async function createComplaint(req, res, next) {
  const writtenFiles = []
  let createdComplaint
  try {
    if (!reportRoles.includes(req.user.role)) return res.status(403).json({ status: 'error', message: 'Only students and faculty can submit campus complaints.' })
    const category = typeof req.body.category === 'string' ? req.body.category : ''
    const description = typeof req.body.description === 'string' ? req.body.description.trim() : ''
    const rawPlace = typeof req.body.qrValue === 'string' && req.body.qrValue.trim()
      ? req.body.qrValue.trim()
      : typeof req.body.resourceId === 'string'
        ? req.body.resourceId.trim()
        : ''
    const resourceCode = extractResourceId(rawPlace)
    if (!COMPLAINT_CATEGORIES.includes(category)) return res.status(400).json({ status: 'error', message: 'Choose a valid complaint category.' })
    if (description.length < 10 || description.length > 2000) return res.status(400).json({ status: 'error', message: 'Describe the hygiene issue in 10 to 2,000 characters.' })
    if (!resourceCode) return res.status(400).json({ status: 'error', message: 'Scan a valid campus QR code or choose a place before submitting.' })

    const invalidPhoto = (req.files || []).find((file) => !isSupportedComplaintImage(file))
    if (invalidPhoto) return res.status(400).json({ status: 'error', message: 'A complaint photo does not contain a valid JPEG, PNG, or WebP image.' })
    const resource = await CampusResource.findOne({ resourceId: resourceCode }).select('_id name resourceId')
    if (!resource) return res.status(404).json({ status: 'error', message: 'No campus resource matches this QR code.' })

    const clientRequestId = typeof req.body.clientRequestId === 'string' && req.body.clientRequestId.trim()
      ? req.body.clientRequestId.trim().slice(0, 120)
      : undefined
    if (clientRequestId) {
      const existing = await Complaint.findOne({ clientRequestId, reporter: req.user._id })
      if (existing) {
        const populatedExisting = await complaintPopulate(Complaint.findById(existing._id))
        return res.status(200).json({
          status: 'ok',
          duplicate: true,
          complaint: serializeComplaint(populatedExisting, req.user),
          message: 'Complaint was already uploaded.',
        })
      }
    }

    const policy = await getComplaintPolicy()
    const title = `${categoryTitles[category]} · ${resource.name}`.slice(0, 160)
    const now = new Date()
    const parsedActionAt = req.body.actionAt ? new Date(req.body.actionAt) : null
    const actionAt = parsedActionAt && !Number.isNaN(parsedActionAt.getTime()) ? parsedActionAt : now
    createdComplaint = await Complaint.create({
      title,
      category,
      description,
      reporter: req.user._id,
      resource: resource._id,
      clientRequestId,
      actionAt,
      uploadedAt: now,
      resolutionDueAt: dueAtAfter(resolutionHours(policy, category), now),
      updates: [{ actor: req.user._id, kind: 'submitted', message: 'Complaint submitted for campus hygiene follow-up.', status: 'open' }],
    })

    await mkdir(complaintUploadsDirectory, { recursive: true })
    for (const file of req.files || []) {
      const filename = `${crypto.randomUUID()}${imageExtensions[file.mimetype]}`
      await writeFile(path.join(complaintUploadsDirectory, filename), file.buffer, { flag: 'wx' })
      writtenFiles.push(filename)
      createdComplaint.photos.push({ filename, mimeType: file.mimetype, size: file.size })
    }
    if (writtenFiles.length) await createdComplaint.save()

    await recordAuditEvent({
      actor: req.user,
      action: 'complaint-submitted',
      resource: resource._id,
      complaint: createdComplaint._id,
      details: { message: `Submitted as ${categoryTitles[category]}.` },
    })
    await notifyActiveSupervisors(
      createdComplaint,
      'submitted',
      `New ${categoryTitles[category].toLowerCase()} complaint at ${resource.name}.`,
    )
    const populated = await complaintPopulate(Complaint.findById(createdComplaint._id))
    const potentialDuplicates = await findPotentialDuplicates(populated)
    return res.status(201).json({
      status: 'ok',
      complaint: serializeComplaint(populated),
      similarReportsFound: potentialDuplicates.length > 0,
      message: potentialDuplicates.length
        ? 'Complaint submitted. Similar reports already exist at this resource; a supervisor will review whether to link them.'
        : 'Complaint submitted and the supervisor team has been notified.',
    })
  } catch (error) {
    try {
      await Promise.all(writtenFiles.map((filename) => unlink(path.join(complaintUploadsDirectory, filename)).catch((unlinkError) => {
        if (unlinkError.code !== 'ENOENT') throw unlinkError
      })))
      if (createdComplaint) await Complaint.deleteOne({ _id: createdComplaint._id })
    } catch (cleanupError) {
      console.error('Unable to remove an incomplete complaint submission.', cleanupError)
    }
    return next(error)
  }
}

export async function serveComplaintPhoto(req, res, next) {
  try {
    if (!isSafeComplaintPhotoFilename(req.params.filename) || invalidId(req.params.complaintId)) {
      return res.status(404).json({ status: 'error', message: 'Complaint photo not found.' })
    }
    const complaint = await Complaint.findById(req.params.complaintId).select('reporter photos assignedSupervisor resource linkedComplaint status approvalStatus')
    if (!complaint || !complaint.photos.some((photo) => photo.filename === req.params.filename)) {
      return res.status(404).json({ status: 'error', message: 'Complaint photo not found.' })
    }
    if (req.user.role === 'supervisor' && !await supervisorCanAccessResource(req.user, complaint.resource)) {
      return res.status(404).json({ status: 'error', message: 'Complaint photo not found.' })
    }
    const isReporter = complaint.reporter.toString() === req.user._id.toString()
    const isAssignedSupervisor = complaint.assignedSupervisor?.toString() === req.user._id.toString()
    const isPublicActivePreview = reportRoles.includes(req.user.role)
      && openStatuses.includes(complaint.status)
      && complaint.approvalStatus !== 'rejected'
      && !complaint.linkedComplaint
    const assignmentField = req.user.role === 'contractor' ? 'assignedContractor' : 'assignedWorker'
    const isAssignedTaskUser = taskRoles.includes(req.user.role) && await CleaningTask.exists({
      complaint: complaint.linkedComplaint || complaint._id,
      [assignmentField]: req.user._id,
    })
    if (!isReporter && !isAssignedSupervisor && !staffRoles.includes(req.user.role) && !isAssignedTaskUser && !isPublicActivePreview) {
      return res.status(404).json({ status: 'error', message: 'Complaint photo not found.' })
    }
    const photo = complaint.photos.find((item) => item.filename === req.params.filename)
    res.set('Cache-Control', 'private, no-store')
    res.type(photo.mimeType)
    return res.send(await readFile(path.join(complaintUploadsDirectory, photo.filename)))
  } catch (error) {
    if (error.code === 'ENOENT') return res.status(404).json({ status: 'error', message: 'Complaint photo not found.' })
    return next(error)
  }
}

export async function serveComplaintResultPhoto(req, res, next) {
  try {
    if (!isSafePhotoFilename(req.params.filename)
      || invalidId(req.params.complaintId)
      || invalidId(req.params.submissionId)) {
      return res.status(404).json({ status: 'error', message: 'Cleaning photo not found.' })
    }
    const complaint = await Complaint.findById(req.params.complaintId).select('reporter resource status linkedComplaint')
    if (!complaint || !['resolved', 'closed'].includes(complaint.status)) {
      return res.status(404).json({ status: 'error', message: 'Cleaning photo not found.' })
    }
    const isReporter = complaint.reporter.toString() === req.user._id.toString()
    const assignmentField = req.user.role === 'contractor' ? 'assignedContractor' : 'assignedWorker'
    const taskComplaintId = complaint.linkedComplaint || complaint._id
    const isAssignedTaskUser = taskRoles.includes(req.user.role) && await CleaningTask.exists({
      complaint: taskComplaintId,
      [assignmentField]: req.user._id,
    })
    if (!isReporter && !staffRoles.includes(req.user.role) && !isAssignedTaskUser) {
      return res.status(404).json({ status: 'error', message: 'Cleaning photo not found.' })
    }
    if (req.user.role === 'supervisor' && !await supervisorCanAccessResource(req.user, complaint.resource)) {
      return res.status(404).json({ status: 'error', message: 'Cleaning photo not found.' })
    }
    const task = await CleaningTask.findOne({
      complaint: taskComplaintId,
      status: 'completed',
      latestSubmission: req.params.submissionId,
    }).select('resource latestSubmission assignedContractor assignedWorker')
    if (!task) return res.status(404).json({ status: 'error', message: 'Cleaning photo not found.' })
    if (taskRoles.includes(req.user.role)
      && task[req.user.role === 'contractor' ? 'assignedContractor' : 'assignedWorker']?.toString() !== req.user._id.toString()) {
      return res.status(404).json({ status: 'error', message: 'Cleaning photo not found.' })
    }
    const submission = await TaskSubmission.findOne({
      _id: req.params.submissionId,
      task: task._id,
      status: 'verified',
    }).select('afterPhotos')
    const photo = submission?.afterPhotos.find((item) => item.filename === req.params.filename)
    if (!photo) return res.status(404).json({ status: 'error', message: 'Cleaning photo not found.' })
    res.set('Cache-Control', 'private, no-store')
    res.type(photo.mimeType)
    return res.send(await readFile(path.join(cleaningUploadsDirectory, photo.filename)))
  } catch (error) {
    if (error.code === 'ENOENT') return res.status(404).json({ status: 'error', message: 'Cleaning photo not found.' })
    return next(error)
  }
}

export async function listSupervisors(req, res, next) {
  try {
    const supervisors = await User.find({ role: 'supervisor', status: 'active' })
      .select('fullName email employeeId')
      .sort({ fullName: 1 })
      .lean()
    return res.json({ status: 'ok', supervisors })
  } catch (error) {
    return next(error)
  }
}

export async function listComplaintContractors(req, res, next) {
  try {
    const result = await getManageableComplaint(req.params.complaintId, req.user)
    if (result.error) return res.status(result.error.status).json({ status: 'error', message: result.error.message })
    const contractors = await User.find({ role: 'contractor', status: 'active' })
      .select('fullName email employeeId phone')
      .sort({ fullName: 1 })
      .lean()
    const eligible = await Promise.all(contractors.map(async (contractor) => {
      if (!await contractorCoversResource(contractor._id, result.complaint.resource._id)) return null
      const [workerCount, activeTaskCount] = await Promise.all([
        User.countDocuments({ role: 'worker', status: 'active', contractor: contractor._id }),
        CleaningTask.countDocuments({
          assignedContractor: contractor._id,
          status: { $in: ['scheduled', 'pending', 'in-progress', 'pending-verification', 're-clean-required'] },
        }),
      ])
      return { ...contractor, workerCount, activeTaskCount }
    }))
    return res.json({ status: 'ok', contractors: eligible.filter(Boolean) })
  } catch (error) {
    return next(error)
  }
}

export async function assignComplaint(req, res, next) {
  try {
    const result = await getManageableComplaint(req.params.complaintId, req.user)
    if (result.error) return res.status(result.error.status).json({ status: 'error', message: result.error.message })
    const complaint = result.complaint
    if (complaint.linkedComplaint) return res.status(409).json({ status: 'error', message: 'This report is linked to an existing issue and cannot be assigned separately.' })
    const supervisorId = req.user.role === 'supervisor' ? req.user._id.toString() : req.body.supervisorId
    if (!supervisorId || invalidId(supervisorId)) return res.status(400).json({ status: 'error', message: 'Choose an active supervisor.' })
    if (!mongoose.isValidObjectId(req.body.contractorId)) return res.status(400).json({ status: 'error', message: 'Choose an active contractor.' })
    if (!['open', 'assigned'].includes(complaint.status)) return res.status(409).json({ status: 'error', message: 'Only open complaints can be assigned or reassigned.' })
    const [supervisor, contractor] = await Promise.all([
      User.findOne({ _id: supervisorId, role: 'supervisor', status: 'active' }).select('_id fullName'),
      User.findOne({ _id: req.body.contractorId, role: 'contractor', status: 'active' }).select('_id fullName'),
    ])
    if (!supervisor) return res.status(400).json({ status: 'error', message: 'Choose an active supervisor account.' })
    if (!contractor) return res.status(400).json({ status: 'error', message: 'Choose an active contractor account.' })
    if (!await contractorCoversResource(contractor._id, complaint.resource._id)) {
      return res.status(400).json({ status: 'error', message: 'The contractor is not assigned to this campus area.' })
    }

    const existingTask = await CleaningTask.findOne({ complaint: complaint._id })
    if (existingTask && !['scheduled', 'pending', 're-clean-required'].includes(existingTask.status)) {
      return res.status(409).json({ status: 'error', message: 'The linked cleaning task cannot be reassigned while work is underway.' })
    }
    const previous = {
      status: complaint.status,
      assignedSupervisor: complaint.assignedSupervisor?._id ?? complaint.assignedSupervisor,
      assignedContractor: complaint.assignedContractor?._id ?? complaint.assignedContractor,
      responsibleTeam: complaint.responsibleTeam,
    }

    if (previous.assignedContractor && previous.assignedContractor.toString() !== contractor._id.toString()) {
      const prevDoc = await User.findById(previous.assignedContractor).select('fullName').lean()
      complaint.previousAssignments = [
        ...(complaint.previousAssignments || []),
        {
          contractor: previous.assignedContractor,
          contractorName: prevDoc?.fullName || 'Previous contractor',
          assignedAt: complaint.reviewedAt || complaint.updatedAt,
          archivedAt: new Date(),
        },
      ]
    }
    complaint.assignedSupervisor = supervisor._id
    complaint.assignedContractor = contractor._id
    complaint.status = 'assigned'
    complaint.approvalStatus = 'approved'
    complaint.rejectionReason = ''
    complaint.reviewedBy = req.user._id
    complaint.reviewedAt = new Date()
    if (typeof req.body.workTypeCategory === 'string') complaint.workTypeCategory = req.body.workTypeCategory.trim().slice(0, 120)
    if (typeof req.body.instructions === 'string') complaint.officerInstructions = req.body.instructions.trim().slice(0, 500)
    if (req.body.targetDeadline) {
      const parsedDeadline = new Date(req.body.targetDeadline)
      if (!Number.isNaN(parsedDeadline.getTime())) {
        complaint.targetDeadline = parsedDeadline
        complaint.resolutionDueAt = parsedDeadline
      }
    }
    let parsedScheduledAt = null
    if (req.body.scheduledAt) {
      const candidate = new Date(req.body.scheduledAt)
      if (Number.isNaN(candidate.getTime())) {
        return res.status(400).json({ status: 'error', message: 'Choose a valid scheduled time slot.' })
      }
      parsedScheduledAt = candidate
    }
    if (typeof req.body.responsibleTeam === 'string') complaint.responsibleTeam = req.body.responsibleTeam.trim().slice(0, 100)
    const slotSuffix = parsedScheduledAt
      ? ` · Scheduled for ${parsedScheduledAt.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`
      : ''
    complaint.updates.push({
      actor: req.user._id,
      kind: 'assigned',
      message: `Assigned to ${contractor.fullName}${complaint.responsibleTeam ? ` · ${complaint.responsibleTeam}` : ''}${slotSuffix}.`,
      status: complaint.status,
    })
    await complaint.save()

    let task
    try {
      if (existingTask) {
        const contractorChanged = existingTask.assignedContractor?.toString() !== contractor._id.toString()
        const scheduleChanged = parsedScheduledAt
          && (!existingTask.scheduledAt || Math.abs(new Date(existingTask.scheduledAt).getTime() - parsedScheduledAt.getTime()) > 1000)
        if (!contractorChanged && !scheduleChanged) {
          task = existingTask
        } else {
          const updateOps = {
            $set: {
              assignedContractor: contractor._id,
              ...(parsedScheduledAt ? { scheduledAt: parsedScheduledAt } : {}),
            },
            $inc: { assignmentVersion: 1 },
          }
          if (contractorChanged) updateOps.$unset = { assignedWorker: 1 }
          task = await CleaningTask.findOneAndUpdate(
            {
              _id: existingTask._id,
              status: { $in: ['scheduled', 'pending', 're-clean-required'] },
              assignmentVersion: existingTask.assignmentVersion,
            },
            updateOps,
            { returnDocument: 'after', runValidators: true },
          )
        }
        if (!task) throw Object.assign(new Error('This task assignment changed. Refresh and try again.'), { statusCode: 409 })
      } else {
        task = await CleaningTask.create({
          title: complaint.title,
          resource: complaint.resource._id,
          complaint: complaint._id,
          assignedContractor: contractor._id,
          scheduledAt: parsedScheduledAt || new Date(),
          status: 'pending',
        })
      }
    } catch (error) {
      complaint.status = previous.status
      complaint.assignedSupervisor = previous.assignedSupervisor
      complaint.assignedContractor = previous.assignedContractor
      complaint.responsibleTeam = previous.responsibleTeam
      complaint.updates.pop()
      try {
        await complaint.save()
      } catch (rollbackError) {
        console.error('Unable to roll back complaint assignment after linked task failure.', rollbackError)
      }
      throw error
    }

    await recordAuditEvent({
      actor: req.user,
      action: 'complaint-assigned',
      resource: complaint.resource._id,
      complaint: complaint._id,
      details: { message: `Assigned to ${contractor.fullName}.` },
    })
    if (!existingTask || previous.assignedContractor?.toString() !== contractor._id.toString()) {
      await recordAuditEvent({
        actor: req.user,
        action: 'task-contractor-assigned',
        resource: task.resource,
        task: task._id,
        complaint: complaint._id,
        details: { message: `Assigned to ${contractor.fullName}.` },
      })
    }
    await notifyComplaintUsers({
      recipients: [complaint.reporter, supervisor._id, contractor._id],
      complaint,
      type: 'assigned',
      message: `Your complaint is assigned to ${contractor.fullName}.`,
    })
    await notifyTaskAssignment({
      recipient: contractor._id,
      task,
      message: `A complaint-linked cleaning task was assigned to you.`,
    })
    await propagateLinkedComplaintUpdate(complaint, {
      actor: req.user._id,
      message: `The complaint is assigned to ${contractor.fullName}.`,
      type: 'assigned',
      kind: 'assigned',
    })
    return res.json({ status: 'ok', complaint: serializeComplaint(await complaintPopulate(Complaint.findById(complaint._id)), req.user) })
  } catch (error) {
    return next(error)
  }
}

export async function inspectComplaint(req, res, next) {
  try {
    const result = await getVisibleComplaint(req.params.complaintId, req.user)
    if (result.error) return res.status(result.error.status).json({ status: 'error', message: result.error.message })
    const serialized = serializeComplaint(result.complaint, req.user)
    const resourceDoc = result.complaint.resource?._id
      ? await CampusResource.findById(result.complaint.resource._id).select('_id name resourceId type parent').lean()
      : null
    const resourceDetails = resourceDoc ? await buildResourceDetails(resourceDoc) : null

    const linkedTaskId = result.complaint.linkedTask?._id
    const submissions = linkedTaskId
      ? await TaskSubmission.find({ task: linkedTaskId })
        .populate('worker', 'fullName employeeId phone email')
        .populate('verifiedBy', 'fullName role')
        .populate('reCleanRequestedBy', 'fullName role')
        .populate('rejectedBy', 'fullName role')
        .populate('contractorReview.reviewedBy', 'fullName role')
        .sort({ attempt: -1, submittedAt: -1 })
        .lean()
      : []

    // Filter active Evidence tab based on role & two-step approval:
    // - Contractor sees submissions waiting for contractor review, OR approved by contractor & awaiting supervisor decision.
    // - Supervisor/Admin sees ONLY submissions approved by contractor (or legacy submissions with no contractorReview status).
    // - Once supervisor verifies/rejects, status !== 'pending-verification', so Evidence tab is empty and entry sits in Evidence History.
    const pendingSubmissions = req.user.role === 'contractor'
      ? submissions.filter((s) => s.status === 'pending-verification' && (!s.contractorReview?.status || s.contractorReview.status !== 'rejected'))
      : ['admin', 'supervisor'].includes(req.user.role)
        ? submissions.filter((s) => s.status === 'pending-verification' && (!s.contractorReview?.status || s.contractorReview.status === 'approved'))
        : submissions.filter((s) => s.status === 'pending-verification')

    const contractorId = result.complaint.assignedContractor?._id
    const contractorWorkers = contractorId
      ? await User.find({ role: 'worker', status: 'active', contractor: contractorId })
        .select('fullName email employeeId phone')
        .sort({ fullName: 1 })
        .lean()
      : []

    // Build QR-verified attendance records from task check-ins & submission evidence attempts
    const attendance = []
    if (submissions.length > 0) {
      submissions.forEach((sub) => {
        attendance.push({
          id: sub._id.toString(),
          worker: sub.worker,
          qrResourceId: sub.qrResourceId,
          checkInAt: sub.resourceVerifiedAt || sub.startedAt,
          checkOutAt: sub.submittedAt,
          verificationStatus: sub.status === 'verified' ? 'verified' : sub.status === 'rejected' ? 'rejected' : 'pending',
          attempt: sub.attempt,
        })
      })
    } else if (result.complaint.linkedTask?.resourceVerifiedAt || result.complaint.linkedTask?.startedAt) {
      const assignedWorkerId = result.complaint.linkedTask.assignedWorker?._id || result.complaint.linkedTask.assignedWorker
      const workerInfo = assignedWorkerId
        ? await User.findById(assignedWorkerId).select('fullName employeeId phone').lean()
        : null
      attendance.push({
        id: `active-${result.complaint.linkedTask._id}`,
        worker: workerInfo,
        qrResourceId: resourceDoc?.resourceId || '',
        checkInAt: result.complaint.linkedTask.resourceVerifiedAt || result.complaint.linkedTask.startedAt,
        checkOutAt: null,
        verificationStatus: 'checked-in',
        attempt: 1,
      })
    }

    const auditFilter = linkedTaskId
      ? { $or: [{ complaint: result.complaint._id }, { task: linkedTaskId }] }
      : { complaint: result.complaint._id }
    const auditEvents = await AuditEvent.find(auditFilter)
      .populate('actor', 'fullName role')
      .populate('resource', 'name resourceId')
      .sort({ occurredAt: -1 })
      .limit(100)
      .lean()

    return res.json({
      status: 'ok',
      dossier: {
        complaint: serialized,
        resourceDetails,
        contractorWorkers,
        previousAssignments: serialized.previousAssignments || [],
        attendance,
        pendingSubmissions,
        evidenceHistory: submissions,
        auditEvents,
      },
    })
  } catch (error) {
    return next(error)
  }
}

export async function verifyAndCompleteComplaint(req, res, next) {
  try {
    const result = await getManageableComplaint(req.params.complaintId, req.user)
    if (result.error) return res.status(result.error.status).json({ status: 'error', message: result.error.message })
    const complaint = result.complaint
    const publishPost = req.body.publishPost === 'true' || req.body.publishPost === true

    const linkedTask = await CleaningTask.findOne({ complaint: complaint._id })
    const latestPending = linkedTask
      ? await TaskSubmission.findOne({ task: linkedTask._id, status: 'pending-verification' }).sort({ attempt: -1 })
      : null

    const now = new Date()
    if (latestPending) {
      latestPending.status = 'verified'
      latestPending.verifiedBy = req.user._id
      latestPending.verifiedAt = now
      await latestPending.save()
    }
    if (linkedTask) {
      linkedTask.status = 'completed'
      linkedTask.completedAt = now
      if (latestPending) linkedTask.latestSubmission = latestPending._id
      await linkedTask.save()
    }

    complaint.status = 'resolved'
    complaint.approvalStatus = 'approved'
    complaint.resolvedAt = now
    complaint.updates.push({
      actor: req.user._id,
      kind: 'status',
      message: publishPost ? 'Verified, completed, and published to campus Posts.' : 'Verified and marked complete.',
      status: 'resolved',
    })
    await complaint.save()

    await recordAuditEvent({
      actor: req.user,
      action: 'complaint-resolved',
      resource: complaint.resource._id,
      complaint: complaint._id,
      task: linkedTask?._id,
      details: { message: publishPost ? 'Verified & published post.' : 'Verified only.' },
    }).catch(() => {})

    await notifyComplaintUsers({
      recipients: [complaint.reporter],
      complaint,
      type: 'resolved',
      message: 'Your complaint has been verified and resolved.',
    }).catch(() => {})

    let createdPost = null
    if (publishPost) {
      const resourceDoc = await CampusResource.findById(complaint.resource._id).select('_id name resourceId type parent').lean()
      const resourceDetails = resourceDoc ? await buildResourceDetails(resourceDoc) : null

      let selectedBeforeRefs = []
      let selectedAfterRefs = []
      try {
        selectedBeforeRefs = req.body.selectedBefore ? JSON.parse(req.body.selectedBefore) : []
        selectedAfterRefs = req.body.selectedAfter ? JSON.parse(req.body.selectedAfter) : []
      } catch {
        selectedBeforeRefs = []
        selectedAfterRefs = []
      }

      const uploadedBefore = await storeUploadedPostPhotos(req.files?.beforeFiles || [])
      const uploadedAfter = await storeUploadedPostPhotos(req.files?.afterFiles || [])

      const beforePhotos = [
        ...(Array.isArray(selectedBeforeRefs) ? selectedBeforeRefs.filter((p) => p?.source && p?.filename && p?.mimeType) : []),
        ...uploadedBefore,
      ]
      const afterPhotos = [
        ...(Array.isArray(selectedAfterRefs) ? selectedAfterRefs.filter((p) => p?.source && p?.filename && p?.mimeType) : []),
        ...uploadedAfter,
      ]

      const postTitle = (typeof req.body.title === 'string' && req.body.title.trim())
        ? req.body.title.trim().slice(0, 160)
        : `Cleanliness Restored at ${resourceDoc?.name || complaint.title}`.slice(0, 160)
      const postDesc = (typeof req.body.description === 'string' && req.body.description.trim())
        ? req.body.description.trim().slice(0, 2000)
        : `Completed cleaning and restored hygiene at ${resourceDoc?.name || 'campus location'}.`
      const completionDate = req.body.completedAt ? new Date(req.body.completedAt) : now

      createdPost = await Post.create({
        title: postTitle,
        description: postDesc,
        locationLabel: (typeof req.body.locationLabel === 'string' && req.body.locationLabel.trim())
          ? req.body.locationLabel.trim().slice(0, 160)
          : (resourceDoc?.name || ''),
        blockName: resourceDetails?.location?.block || '',
        resourceCode: resourceDoc?.resourceId || '',
        teamLabel: (typeof req.body.teamLabel === 'string' && req.body.teamLabel.trim())
          ? req.body.teamLabel.trim().slice(0, 160)
          : (complaint.assignedContractor?.fullName || 'Campus Hygiene Team'),
        highlightBadge: (typeof req.body.highlightBadge === 'string' ? req.body.highlightBadge.trim().slice(0, 60) : ''),
        completedAt: Number.isNaN(completionDate.getTime()) ? now : completionDate,
        complaint: complaint._id,
        task: linkedTask?._id || null,
        resource: complaint.resource._id,
        beforePhotos,
        afterPhotos,
        publishedBy: req.user._id,
      })
    }

    return res.json({
      status: 'ok',
      complaint: serializeComplaint(await complaintPopulate(Complaint.findById(complaint._id)), req.user),
      post: createdPost,
    })
  } catch (error) {
    return next(error)
  }
}

export async function rejectComplaint(req, res, next) {
  try {
    const result = await getManageableComplaint(req.params.complaintId, req.user)
    if (result.error) return res.status(result.error.status).json({ status: 'error', message: result.error.message })
    const complaint = result.complaint
    if (complaint.linkedComplaint) {
      return res.status(409).json({ status: 'error', message: 'This report is linked to an existing issue and cannot be rejected separately.' })
    }
    if (!['open', 'assigned'].includes(complaint.status) || complaint.approvalStatus === 'rejected') {
      return res.status(409).json({ status: 'error', message: 'Only open or assigned complaints can be rejected.' })
    }
    const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : ''
    if (reason.length < 5 || reason.length > 500) {
      return res.status(400).json({ status: 'error', message: 'Enter a rejection reason between 5 and 500 characters.' })
    }
    complaint.approvalStatus = 'rejected'
    complaint.rejectionReason = reason
    complaint.reviewedBy = req.user._id
    complaint.reviewedAt = new Date()
    complaint.status = 'closed'
    complaint.closedAt = new Date()
    complaint.rejectionCount = (complaint.rejectionCount || 0) + 1
    complaint.updates.push({
      actor: req.user._id,
      kind: 'rejected',
      message: `Complaint rejected: ${reason}`,
      status: 'closed',
    })
    await complaint.save()

    await recordAuditEvent({
      actor: req.user,
      action: 'complaint-work-rejected',
      resource: complaint.resource._id,
      complaint: complaint._id,
      details: { message: `Rejected: ${reason}` },
    }).catch(() => {})

    await notifyComplaintUsers({
      recipients: [complaint.reporter],
      complaint,
      type: 'rejected',
      message: `Your complaint was rejected: ${reason}`,
    }).catch(() => {})

    return res.json({
      status: 'ok',
      complaint: serializeComplaint(await complaintPopulate(Complaint.findById(complaint._id)), req.user),
    })
  } catch (error) {
    return next(error)
  }
}

export async function updateComplaintStatus(req, res, next) {
  try {
    const result = await getManageableComplaint(req.params.complaintId, req.user)
    if (result.error) return res.status(result.error.status).json({ status: 'error', message: result.error.message })
    const complaint = result.complaint
    if (complaint.linkedComplaint) return res.status(409).json({ status: 'error', message: 'This linked report follows the status of its existing issue.' })
    const nextStatus = req.body.status
    if (['in-progress', 'resolved'].includes(nextStatus)) {
      const linkedTask = await CleaningTask.findOne({ complaint: complaint._id }).populate('latestSubmission')
      if (nextStatus === 'in-progress' && linkedTask?.status !== 'in-progress') {
        return res.status(409).json({ status: 'error', message: 'Work status follows the worker task after QR verification.' })
      }
      if (nextStatus === 'resolved'
        && (linkedTask?.status !== 'completed' || linkedTask.latestSubmission?.status !== 'verified')) {
        return res.status(409).json({ status: 'error', message: 'A complaint can be resolved only after a supervisor approves worker evidence.' })
      }
    }
    const allowed = complaint.status === 'assigned'
      ? ['in-progress']
      : complaint.status === 'in-progress'
        ? ['resolved']
        : []
    if (!allowed.includes(nextStatus)) return res.status(409).json({ status: 'error', message: 'Complaint status must move from assigned to in progress, then to resolved.' })
    const message = typeof req.body.message === 'string' && req.body.message.trim()
      ? req.body.message.trim()
      : nextStatus === 'resolved' ? 'The issue has been resolved. Please confirm the result.' : 'Work has started on this complaint.'
    if (message.length > 500) return res.status(400).json({ status: 'error', message: 'Progress updates must be 500 characters or fewer.' })

    complaint.status = nextStatus
    if (nextStatus === 'resolved') complaint.resolvedAt = new Date()
    complaint.updates.push({ actor: req.user._id, kind: 'status', message, status: nextStatus })
    await complaint.save()
    if (nextStatus === 'resolved') {
      await recordAuditEvent({
        actor: req.user,
        action: 'complaint-resolved',
        resource: complaint.resource._id,
        complaint: complaint._id,
        details: { message },
      })
    } else {
      await recordAuditEvent({
        actor: req.user,
        action: 'complaint-progress',
        resource: complaint.resource._id,
        complaint: complaint._id,
        details: { message },
      })
    }
    await notifyComplaintUsers({
      recipients: [complaint.reporter],
      complaint,
      type: nextStatus === 'resolved' ? 'resolved' : 'updated',
      message: nextStatus === 'resolved' ? 'Your complaint is marked resolved. Please review it.' : 'Work has started on your complaint.',
    })
    await propagateLinkedComplaintUpdate(complaint, {
      actor: req.user._id,
      message,
      type: nextStatus === 'resolved' ? 'resolved' : 'updated',
      kind: 'status',
    })
    return res.json({ status: 'ok',     complaint: serializeComplaint(await complaintPopulate(Complaint.findById(complaint._id)), req.user) })
  } catch (error) {
    return next(error)
  }
}

export async function addComplaintUpdate(req, res, next) {
  try {
    const result = await getManageableComplaint(req.params.complaintId, req.user)
    if (result.error) return res.status(result.error.status).json({ status: 'error', message: result.error.message })
    if (!openStatuses.includes(result.complaint.status)) return res.status(409).json({ status: 'error', message: 'Progress updates are available while a complaint is active.' })
    if (result.complaint.linkedComplaint) return res.status(409).json({ status: 'error', message: 'Progress updates are managed on the existing linked issue.' })
    if (!validMessage(req.body.message)) return res.status(400).json({ status: 'error', message: 'Progress updates must be between 5 and 500 characters.' })
    result.complaint.updates.push({
      actor: req.user._id,
      kind: 'progress',
      message: req.body.message.trim(),
      status: result.complaint.status,
    })
    await result.complaint.save()
    await recordAuditEvent({
      actor: req.user,
      action: 'complaint-progress',
      resource: result.complaint.resource._id,
      complaint: result.complaint._id,
      details: { message: req.body.message.trim() },
    })
    await notifyComplaintUsers({
      recipients: [result.complaint.reporter],
      complaint: result.complaint,
      type: 'updated',
      message: `New progress update: ${req.body.message.trim().slice(0, 160)}`,
    })
    await propagateLinkedComplaintUpdate(result.complaint, {
      actor: req.user._id,
      message: req.body.message.trim(),
      kind: 'progress',
    })
    return res.json({ status: 'ok', complaint: serializeComplaint(await complaintPopulate(Complaint.findById(result.complaint._id))) })
  } catch (error) {
    return next(error)
  }
}

export async function linkComplaint(req, res, next) {
  try {
    const result = await getManageableComplaint(req.params.complaintId, req.user)
    if (result.error) return res.status(result.error.status).json({ status: 'error', message: result.error.message })
    if (!staffRoles.includes(req.user.role)) return res.status(403).json({ status: 'error', message: 'Only campus staff can link duplicate complaints.' })
    if (invalidId(req.body.targetComplaintId) || req.body.targetComplaintId === req.params.complaintId) {
      return res.status(400).json({ status: 'error', message: 'Choose a different existing complaint to link.' })
    }
    const source = result.complaint
    if (source.linkedComplaint) return res.status(409).json({ status: 'error', message: 'This complaint is already linked to an issue.' })
    if (source.status !== 'open' || await CleaningTask.exists({ complaint: source._id })) {
      return res.status(409).json({ status: 'error', message: 'Only open reports without an assigned cleaning task can be linked.' })
    }
    const target = await Complaint.findOne({
      _id: req.body.targetComplaintId,
      resource: source.resource._id,
      category: source.category,
      status: { $in: openStatuses },
      linkedComplaint: null,
    })
    if (!target) return res.status(400).json({ status: 'error', message: 'Choose an active, unlinked complaint for the same resource and category.' })
    source.linkedComplaint = target._id
    source.status = target.status
    source.assignedSupervisor = target.assignedSupervisor
    source.responsibleTeam = target.responsibleTeam
    source.resolutionDueAt = target.resolutionDueAt
    source.resolvedAt = undefined
    source.updates.push({
      actor: req.user._id,
      kind: 'linked',
      message: `Linked to existing issue ${target._id.toString()}. This report remains visible to its reporter.`,
      status: source.status,
    })
    await source.save()
    await recordAuditEvent({
      actor: req.user,
      action: 'complaint-linked',
      resource: source.resource._id,
      complaint: source._id,
      details: { message: `Linked to issue ${target._id.toString()}.` },
    })
    await notifyComplaintUsers({
      recipients: [source.reporter],
      complaint: source,
      type: 'linked',
      message: 'A supervisor linked your report to an existing issue at this resource.',
    })
    return res.json({ status: 'ok', complaint: serializeComplaint(await complaintPopulate(Complaint.findById(source._id))) })
  } catch (error) {
    return next(error)
  }
}

export async function confirmComplaintResolution(req, res, next) {
  try {
    const result = await getVisibleComplaint(req.params.complaintId, req.user)
    if (result.error) return res.status(result.error.status).json({ status: 'error', message: result.error.message })
    const complaint = result.complaint
    if (complaint.reporter._id.toString() !== req.user._id.toString()) return res.status(403).json({ status: 'error', message: 'Only the reporter can confirm this resolution.' })
    if (complaint.status !== 'resolved') return res.status(409).json({ status: 'error', message: 'Only resolved complaints can be confirmed.' })
    const cleanlinessRating = Number(req.body.cleanlinessRating)
    if (!Number.isInteger(cleanlinessRating) || cleanlinessRating < 1 || cleanlinessRating > 5) {
      return res.status(400).json({ status: 'error', message: 'Choose a cleanliness rating from 1 to 5.' })
    }
    const ratingComment = typeof req.body.ratingComment === 'string' ? req.body.ratingComment.trim() : ''
    if (ratingComment.length > 500) return res.status(400).json({ status: 'error', message: 'Rating comments must be 500 characters or fewer.' })
    complaint.status = 'closed'
    complaint.closedAt = new Date()
    complaint.cleanlinessRating = cleanlinessRating
    complaint.ratingComment = ratingComment
    complaint.updates.push({
      actor: req.user._id,
      kind: 'resolution-confirmed',
      message: `Reporter confirmed resolution with a ${cleanlinessRating}/5 cleanliness rating.${ratingComment ? ` ${ratingComment}` : ''}`,
      status: 'closed',
    })
    await complaint.save()
    await recordAuditEvent({
      actor: req.user,
      action: 'complaint-closed',
      resource: complaint.resource._id,
      complaint: complaint._id,
      details: { message: `Reporter confirmed resolution with a ${cleanlinessRating}/5 cleanliness rating.` },
    })
    if (complaint.assignedSupervisor) {
      await notifyComplaintUsers({
        recipients: [complaint.assignedSupervisor],
        complaint,
        type: 'updated',
        message: `The reporter closed "${complaint.title}" with a ${cleanlinessRating}/5 rating.`,
      })
    }
    return res.json({ status: 'ok', complaint: serializeComplaint(await complaintPopulate(Complaint.findById(complaint._id))) })
  } catch (error) {
    return next(error)
  }
}

export async function reopenComplaint(req, res, next) {
  try {
    const result = await getVisibleComplaint(req.params.complaintId, req.user)
    if (result.error) return res.status(result.error.status).json({ status: 'error', message: result.error.message })
    const complaint = result.complaint
    if (complaint.reporter._id.toString() !== req.user._id.toString()) return res.status(403).json({ status: 'error', message: 'Only the reporter can reopen this complaint.' })
    if (!['resolved', 'closed'].includes(complaint.status)) return res.status(409).json({ status: 'error', message: 'Only resolved or closed complaints can be reopened.' })
    if (!validMessage(req.body.reason)) return res.status(400).json({ status: 'error', message: 'Explain why the resolution is unsatisfactory in 5 to 500 characters.' })
    const policy = await getComplaintPolicy()
    complaint.reopenCount += 1
    complaint.status = 'open'
    complaint.resolvedAt = undefined
    complaint.closedAt = undefined
    complaint.supervisorEscalatedAt = undefined
    complaint.escalatedAt = undefined
    complaint.resolutionDueAt = dueAtAfter(resolutionHours(policy, complaint.category))
    complaint.updates.push({ actor: req.user._id, kind: 'reopened', message: req.body.reason.trim(), status: 'open' })
    if (!complaint.linkedComplaint) {
      const task = await CleaningTask.findOne({ complaint: complaint._id })
      if (task) {
        const resetTask = await CleaningTask.findOneAndUpdate(
          { _id: task._id, status: 'completed', latestSubmission: task.latestSubmission },
          {
            $set: { status: 'pending' },
            $unset: { assignedWorker: 1, latestSubmission: 1, completedAt: 1, startedAt: 1, resourceVerifiedAt: 1 },
            $inc: { assignmentVersion: 1 },
          },
          { returnDocument: 'after', runValidators: true },
        )
        if (!resetTask) return res.status(409).json({ status: 'error', message: 'The linked cleaning task changed. Refresh and try again.' })
      }
    }
    await complaint.save()
    await recordAuditEvent({
      actor: req.user,
      action: 'complaint-reopened',
      resource: complaint.resource._id,
      complaint: complaint._id,
      details: { message: req.body.reason.trim() },
    })
    let linkedIssue = null
    if (complaint.linkedComplaint) {
      linkedIssue = await Complaint.findById(complaint.linkedComplaint._id)
      if (linkedIssue && ['resolved', 'closed'].includes(linkedIssue.status)) {
        const linkedTask = await CleaningTask.findOne({ complaint: linkedIssue._id })
        if (linkedTask) {
          const resetTask = await CleaningTask.findOneAndUpdate(
            { _id: linkedTask._id, status: 'completed', latestSubmission: linkedTask.latestSubmission },
            {
              $set: { status: 'pending' },
              $unset: { assignedWorker: 1, latestSubmission: 1, completedAt: 1, startedAt: 1, resourceVerifiedAt: 1 },
              $inc: { assignmentVersion: 1 },
            },
            { returnDocument: 'after', runValidators: true },
          )
          if (!resetTask) return res.status(409).json({ status: 'error', message: 'The linked cleaning task changed. Refresh and try again.' })
        }
        linkedIssue.status = 'open'
        linkedIssue.reopenCount += 1
        linkedIssue.resolvedAt = undefined
        linkedIssue.closedAt = undefined
        linkedIssue.supervisorEscalatedAt = undefined
        linkedIssue.escalatedAt = undefined
        linkedIssue.resolutionDueAt = dueAtAfter(resolutionHours(policy, linkedIssue.category))
        linkedIssue.updates.push({
          actor: req.user._id,
          kind: 'reopened',
          message: `A reporter reopened a linked report: ${req.body.reason.trim()}`,
          status: 'open',
        })
        await linkedIssue.save()
        await recordAuditEvent({
          actor: req.user,
          action: 'complaint-reopened',
          resource: linkedIssue.resource,
          complaint: linkedIssue._id,
          details: { message: 'A linked report was reopened for follow-up.' },
        })
        await notifyComplaintUsers({
          recipients: [linkedIssue.reporter],
          complaint: linkedIssue,
          type: 'reopened',
          message: 'A linked report was reopened, so this issue is active again.',
        })
        await notifyActiveSupervisors(linkedIssue, 'reopened', `A linked report reopened "${linkedIssue.title}".`)
        await propagateLinkedComplaintUpdate(linkedIssue, {
          actor: req.user._id,
          message: 'A linked reporter reopened this issue for additional follow-up.',
          type: 'reopened',
          kind: 'reopened',
          excludeId: complaint._id,
        })
      }
    } else {
      await propagateLinkedComplaintUpdate(complaint, {
        actor: req.user._id,
        message: req.body.reason.trim(),
        type: 'reopened',
        kind: 'reopened',
      })
    }
    await notifyActiveSupervisors(complaint, 'reopened', `A reporter reopened "${complaint.title}" as unsatisfactory.`)
    if (complaint.reopenCount >= 2) {
      await escalateRepeatedComplaint(
        complaint,
        req.user,
        'The complaint was rejected or reopened at least twice and requires administrator review.',
      )
    }
    if (complaint.assignedSupervisor) {
      await notifyComplaintUsers({
        recipients: [complaint.assignedSupervisor],
        complaint,
        type: 'reopened',
        message: `A reporter reopened "${complaint.title}" as unsatisfactory.`,
      })
    }
    return res.json({ status: 'ok', complaint: serializeComplaint(await complaintPopulate(Complaint.findById(complaint._id))) })
  } catch (error) {
    return next(error)
  }
}

export async function getComplaintPolicySettings(req, res, next) {
  try {
    return res.json({ status: 'ok', policy: policyResponse(await getComplaintPolicy()) })
  } catch (error) {
    return next(error)
  }
}

export async function updateComplaintPolicySettings(req, res, next) {
  try {
    const input = req.body.resolutionHours
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      return res.status(400).json({ status: 'error', message: 'Provide resolution hours for each complaint category.' })
    }
    const resolutionHoursValue = {}
    for (const category of COMPLAINT_CATEGORIES) {
      const hours = Number(input[category])
      if (!Number.isInteger(hours) || hours < 1 || hours > 720) {
        return res.status(400).json({ status: 'error', message: `Resolution time for ${categoryTitles[category]} must be a whole number from 1 to 720 hours.` })
      }
      resolutionHoursValue[category] = hours
    }
    const escalationAfterHours = Number(req.body.escalationAfterHours)
    if (!Number.isInteger(escalationAfterHours) || escalationAfterHours < 1 || escalationAfterHours > 720) {
      return res.status(400).json({ status: 'error', message: 'Admin escalation delay must be a whole number from 1 to 720 hours after the deadline.' })
    }
    const policy = await ComplaintPolicy.findOneAndUpdate(
      { key: 'default' },
      { $set: { resolutionHours: resolutionHoursValue, escalationAfterHours } },
      { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
    )
    return res.json({ status: 'ok', policy: policyResponse(policy) })
  } catch (error) {
    return next(error)
  }
}

export async function listComplaintNotifications(req, res, next) {
  try {
    const [notifications, unreadCount] = await Promise.all([
      ComplaintNotification.find({ recipient: req.user._id })
        .populate('complaint', 'title status')
        .sort({ createdAt: -1 })
        .limit(30)
        .lean(),
      ComplaintNotification.countDocuments({ recipient: req.user._id, readAt: null }),
    ])
    return res.json({ status: 'ok', notifications, unreadCount })
  } catch (error) {
    return next(error)
  }
}

export async function markComplaintNotificationRead(req, res, next) {
  try {
    if (invalidId(req.params.notificationId)) return res.status(400).json({ status: 'error', message: 'Choose a valid notification.' })
    const notification = await ComplaintNotification.findOneAndUpdate(
      { _id: req.params.notificationId, recipient: req.user._id, readAt: null },
      { $set: { readAt: new Date() } },
      { returnDocument: 'after' },
    )
    if (!notification) return res.status(404).json({ status: 'error', message: 'Unread complaint notification not found.' })
    return res.json({ status: 'ok', notification })
  } catch (error) {
    return next(error)
  }
}
