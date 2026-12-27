import crypto from 'node:crypto'
import mongoose from 'mongoose'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import CampusResource from '../models/CampusResource.js'
import AuditEvent from '../models/AuditEvent.js'
import Complaint, { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES } from '../models/Complaint.js'
import ComplaintNotification from '../models/ComplaintNotification.js'
import ComplaintPolicy from '../models/ComplaintPolicy.js'
import User from '../models/User.js'
import { recordAuditEvent } from '../utils/auditEvents.js'
import {
  DEFAULT_RESOLUTION_HOURS,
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

const staffRoles = ['admin', 'supervisor']
const reportRoles = ['student', 'faculty']
const openStatuses = ['open', 'assigned', 'in-progress']
const categoryTitles = {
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
    .populate('reporter', 'fullName role')
    .populate('resource', 'name resourceId type')
    .populate('assignedSupervisor', 'fullName email role')
    .populate('linkedComplaint', 'title category status')
    .populate('updates.actor', 'fullName role')
    .populate('escalationHistory.actor', 'fullName role')
}

function serializeComplaint(complaint) {
  const value = typeof complaint.toObject === 'function' ? complaint.toObject() : complaint
  return {
    ...value,
    photos: (value.photos || []).map((photo) => ({
      ...photo,
      url: complaintPhotoPath(value._id, photo.filename),
    })),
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
  if (!canViewComplaint(user, complaint)) return { error: { status: 404, message: 'Complaint not found.' } }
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

export async function resolveComplaintResource(req, res, next) {
  try {
    const qrValue = typeof req.query.qrValue === 'string' ? req.query.qrValue.trim() : ''
    const match = /^ISWACHH:([A-Z0-9-]{2,64})$/.exec(qrValue)
    if (!match) return res.status(400).json({ status: 'error', message: 'Scan or enter a valid i-Swachh campus resource QR code.' })
    const resource = await CampusResource.findOne({ resourceId: match[1] }).select('name resourceId type')
    if (!resource) return res.status(404).json({ status: 'error', message: 'No campus resource matches this QR code.' })
    return res.json({ status: 'ok', resource })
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
    if (req.query.overdue === 'true') {
      filter.status = { $in: openStatuses }
      filter.resolutionDueAt = { $lt: new Date() }
      filter.linkedComplaint = null
    }

    const [complaints, total, statusCounts] = await Promise.all([
      complaintPopulate(Complaint.find(filter))
        .sort({ resolutionDueAt: 1, createdAt: -1 })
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
      complaints: complaints.map((complaint) => serializeComplaint(complaint)),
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
    const complaint = serializeComplaint(result.complaint)
    if (staffRoles.includes(req.user.role)) {
      complaint.potentialDuplicates = await findPotentialDuplicates(result.complaint)
    }
    return res.json({ status: 'ok', complaint })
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
    const qrValue = typeof req.body.qrValue === 'string' ? req.body.qrValue.trim() : ''
    const match = /^ISWACHH:([A-Z0-9-]{2,64})$/.exec(qrValue)
    if (!COMPLAINT_CATEGORIES.includes(category)) return res.status(400).json({ status: 'error', message: 'Choose a valid complaint category.' })
    if (description.length < 10 || description.length > 2000) return res.status(400).json({ status: 'error', message: 'Describe the hygiene issue in 10 to 2,000 characters.' })
    if (!match) return res.status(400).json({ status: 'error', message: 'Scan or enter a valid campus resource QR code before submitting.' })

    const invalidPhoto = (req.files || []).find((file) => !isSupportedComplaintImage(file))
    if (invalidPhoto) return res.status(400).json({ status: 'error', message: 'A complaint photo does not contain a valid JPEG, PNG, or WebP image.' })
    const resource = await CampusResource.findOne({ resourceId: match[1] }).select('_id name resourceId')
    if (!resource) return res.status(404).json({ status: 'error', message: 'No campus resource matches this QR code.' })

    const policy = await getComplaintPolicy()
    const title = `${categoryTitles[category]} · ${resource.name}`.slice(0, 160)
    const now = new Date()
    createdComplaint = await Complaint.create({
      title,
      category,
      description,
      reporter: req.user._id,
      resource: resource._id,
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
    const complaint = await Complaint.findById(req.params.complaintId).select('reporter photos assignedSupervisor resource')
    if (!complaint || !complaint.photos.some((photo) => photo.filename === req.params.filename)) {
      return res.status(404).json({ status: 'error', message: 'Complaint photo not found.' })
    }
    if (req.user.role === 'supervisor' && !await supervisorCanAccessResource(req.user, complaint.resource)) {
      return res.status(404).json({ status: 'error', message: 'Complaint photo not found.' })
    }
    const isReporter = complaint.reporter.toString() === req.user._id.toString()
    const isAssignedSupervisor = complaint.assignedSupervisor?.toString() === req.user._id.toString()
    if (!isReporter && !isAssignedSupervisor && !staffRoles.includes(req.user.role)) {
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

export async function assignComplaint(req, res, next) {
  try {
    const result = await getManageableComplaint(req.params.complaintId, req.user)
    if (result.error) return res.status(result.error.status).json({ status: 'error', message: result.error.message })
    const complaint = result.complaint
    if (complaint.linkedComplaint) return res.status(409).json({ status: 'error', message: 'This report is linked to an existing issue and cannot be assigned separately.' })
    const supervisorId = req.user.role === 'supervisor' ? req.user._id.toString() : req.body.supervisorId
    if (!supervisorId || invalidId(supervisorId)) return res.status(400).json({ status: 'error', message: 'Choose an active supervisor.' })
    if (!['open', 'assigned'].includes(complaint.status)) return res.status(409).json({ status: 'error', message: 'Only open complaints can be assigned or reassigned.' })
    const supervisor = await User.findOne({ _id: supervisorId, role: 'supervisor', status: 'active' }).select('_id fullName')
    if (!supervisor) return res.status(400).json({ status: 'error', message: 'Choose an active supervisor account.' })

    complaint.assignedSupervisor = supervisor._id
    complaint.status = 'assigned'
    if (typeof req.body.responsibleTeam === 'string') complaint.responsibleTeam = req.body.responsibleTeam.trim().slice(0, 100)
    complaint.updates.push({
      actor: req.user._id,
      kind: 'assigned',
      message: `Assigned to ${supervisor.fullName}${complaint.responsibleTeam ? ` · ${complaint.responsibleTeam}` : ''}.`,
      status: complaint.status,
    })
    await complaint.save()
    await recordAuditEvent({
      actor: req.user,
      action: 'complaint-assigned',
      resource: complaint.resource._id,
      complaint: complaint._id,
      details: { message: `Assigned to ${supervisor.fullName}.` },
    })
    await notifyComplaintUsers({
      recipients: [complaint.reporter, supervisor._id],
      complaint,
      type: 'assigned',
      message: `Your complaint is assigned to ${supervisor.fullName}.`,
    })
    await propagateLinkedComplaintUpdate(complaint, {
      actor: req.user._id,
      message: `The complaint is assigned to ${supervisor.fullName}.`,
      type: 'assigned',
      kind: 'assigned',
    })
    return res.json({ status: 'ok', complaint: serializeComplaint(await complaintPopulate(Complaint.findById(complaint._id))) })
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
    return res.json({ status: 'ok', complaint: serializeComplaint(await complaintPopulate(Complaint.findById(complaint._id))) })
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
    complaint.status = 'open'
    complaint.resolvedAt = undefined
    complaint.closedAt = undefined
    complaint.supervisorEscalatedAt = undefined
    complaint.escalatedAt = undefined
    complaint.resolutionDueAt = dueAtAfter(resolutionHours(policy, complaint.category))
    complaint.updates.push({ actor: req.user._id, kind: 'reopened', message: req.body.reason.trim(), status: 'open' })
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
        linkedIssue.status = 'open'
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
