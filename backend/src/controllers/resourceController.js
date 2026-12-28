import crypto from 'node:crypto'
import mongoose from 'mongoose'
import QRCode from 'qrcode'
import AdminActivity from '../models/AdminActivity.js'
import CampusResource, { CLEANING_FREQUENCIES, RESOURCE_TYPES } from '../models/CampusResource.js'
import CleaningRecord from '../models/CleaningRecord.js'
import CleaningSchedule from '../models/CleaningSchedule.js'
import CleaningTask from '../models/CleaningTask.js'
import User from '../models/User.js'
import { recordAdminActivity } from '../utils/adminActivity.js'
import { buildResourceQrUrl } from '../utils/resourceQr.js'

const parentTypeByResourceType = {
  building: null,
  block: 'building',
  floor: 'block',
  classroom: 'floor',
  washroom: 'floor',
  laboratory: 'floor',
  facility: 'floor',
}

const resourcePrefix = {
  building: 'BLD',
  block: 'BLK',
  floor: 'FLR',
  classroom: 'CLS',
  washroom: 'WSH',
  laboratory: 'LAB',
  facility: 'FAC',
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function pagination(query) {
  const page = Number.parseInt(query.page ?? '1', 10)
  const limit = Number.parseInt(query.limit ?? '10', 10)
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    return null
  }
  return { page, limit }
}

function normalizeResourceFields(body, resourceType) {
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const cleaningFrequency = body.cleaningFrequency ?? 'daily'
  const customFrequencyDays = body.customFrequencyDays === '' || body.customFrequencyDays == null
    ? undefined
    : Number(body.customFrequencyDays)
  const usageScore = body.usageScore === '' || body.usageScore == null ? undefined : Number(body.usageScore)
  const notes = typeof body.notes === 'string' ? body.notes.trim() : ''

  if (name.length < 2 || name.length > 120) {
    return { error: 'Resource name must be between 2 and 120 characters.' }
  }
  if (!CLEANING_FREQUENCIES.includes(cleaningFrequency)) {
    return { error: 'Choose a valid cleaning frequency.' }
  }
  if (cleaningFrequency === 'custom' && (!Number.isInteger(customFrequencyDays) || customFrequencyDays < 1 || customFrequencyDays > 365)) {
    return { error: 'Custom cleaning frequency must be between 1 and 365 days.' }
  }
  if (usageScore !== undefined && (!Number.isInteger(usageScore) || usageScore < 0 || usageScore > 100)) {
    return { error: 'Resource usage score must be a whole number from 0 to 100.' }
  }
  if (notes.length > 500) return { error: 'Resource notes must be 500 characters or fewer.' }
  if (!RESOURCE_TYPES.includes(resourceType)) return { error: 'Choose a valid resource type.' }

  return {
    value: {
      name,
      cleaningFrequency,
      customFrequencyDays: cleaningFrequency === 'custom' ? customFrequencyDays : undefined,
      usageScore,
      notes: notes || undefined,
    },
  }
}

async function validateParent(resourceType, parentId, currentResourceId) {
  const expectedParentType = parentTypeByResourceType[resourceType]

  if (!expectedParentType) {
    if (parentId) return { error: 'Buildings cannot have a parent resource.' }
    return { value: null }
  }
  if (!parentId || !mongoose.isValidObjectId(parentId)) {
    return { error: `${resourceType} resources must belong to a ${expectedParentType}.` }
  }

  const parent = await CampusResource.findById(parentId).select('type name parent')
  if (!parent || parent.type !== expectedParentType) {
    return { error: `Choose an existing ${expectedParentType} as the parent.` }
  }

  let ancestor = parent
  while (ancestor) {
    if (currentResourceId && ancestor.id === currentResourceId.toString()) {
      return { error: 'A resource cannot be moved inside its own hierarchy.' }
    }
    ancestor = ancestor.parent
      ? await CampusResource.findById(ancestor.parent).select('type name parent')
      : null
  }

  return { value: parent._id }
}

export async function listResources(req, res, next) {
  try {
    const pageInfo = pagination(req.query)
    if (!pageInfo) return res.status(400).json({ status: 'error', message: 'Page must be positive and limit must be between 1 and 100.' })
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : ''
    if (search.length > 100) return res.status(400).json({ status: 'error', message: 'Search must be 100 characters or fewer.' })
    if (req.query.type && !RESOURCE_TYPES.includes(req.query.type)) {
      return res.status(400).json({ status: 'error', message: 'Choose a valid resource type filter.' })
    }

    const filter = {}
    if (req.query.type) filter.type = req.query.type
    if (search) {
      const expression = new RegExp(escapeRegex(search), 'i')
      filter.$or = [{ name: expression }, { resourceId: expression }]
    }

    const [resources, total] = await Promise.all([
      CampusResource.find(filter)
        .populate('parent', 'name type resourceId')
        .sort({ type: 1, name: 1 })
        .skip((pageInfo.page - 1) * pageInfo.limit)
        .limit(pageInfo.limit)
        .lean(),
      CampusResource.countDocuments(filter),
    ])

    return res.json({
      status: 'ok',
      resources,
      pagination: {
        ...pageInfo,
        total,
        pages: Math.ceil(total / pageInfo.limit),
      },
    })
  } catch (error) {
    return next(error)
  }
}

export async function resourceTree(req, res, next) {
  try {
    const resources = await CampusResource.find()
      .populate('parent', 'name type resourceId')
      .sort({ type: 1, name: 1 })
      .lean()
    return res.json({ status: 'ok', resources })
  } catch (error) {
    return next(error)
  }
}

export async function createResource(req, res, next) {
  try {
    const { type, parentId } = req.body
    const normalized = normalizeResourceFields(req.body, type)
    if (normalized.error) return res.status(400).json({ status: 'error', message: normalized.error })
    const parent = await validateParent(type, parentId, null)
    if (parent.error) return res.status(400).json({ status: 'error', message: parent.error })

    const resourceId = `SCET-${resourcePrefix[type]}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`
    const resource = await CampusResource.create({
      ...normalized.value,
      type,
      parent: parent.value,
      resourceId,
    })
    await recordAdminActivity({
      actor: req.user,
      action: 'resource-created',
      description: `Added ${type}: ${resource.name}`,
      targetType: 'resource',
      targetId: resource._id,
    })
    return res.status(201).json({ status: 'ok', resource })
  } catch (error) {
    return next(error)
  }
}

export async function getResource(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.resourceId)) {
      return res.status(400).json({ status: 'error', message: 'Resource ID is invalid.' })
    }
    const resource = await CampusResource.findById(req.params.resourceId)
      .populate('parent', 'name type resourceId')
      .lean()
    if (!resource) return res.status(404).json({ status: 'error', message: 'Campus resource not found.' })

    const cleaningHistory = await CleaningRecord.find({ resource: resource._id })
      .populate('performedBy', 'fullName role')
      .sort({ completedAt: -1 })
      .limit(25)
      .lean()
    return res.json({ status: 'ok', resource, cleaningHistory })
  } catch (error) {
    return next(error)
  }
}

export async function updateResource(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.resourceId)) {
      return res.status(400).json({ status: 'error', message: 'Resource ID is invalid.' })
    }
    const resource = await CampusResource.findById(req.params.resourceId)
    if (!resource) return res.status(404).json({ status: 'error', message: 'Campus resource not found.' })

    const normalized = normalizeResourceFields(req.body, resource.type)
    if (normalized.error) return res.status(400).json({ status: 'error', message: normalized.error })
    const nextParentId = Object.hasOwn(req.body, 'parentId')
      ? req.body.parentId
      : resource.parent?.toString()
    const parent = await validateParent(resource.type, nextParentId, resource._id)
    if (parent.error) return res.status(400).json({ status: 'error', message: parent.error })

    resource.name = normalized.value.name
    resource.parent = parent.value
    resource.cleaningFrequency = normalized.value.cleaningFrequency
    resource.customFrequencyDays = normalized.value.customFrequencyDays
    if (normalized.value.usageScore !== undefined) resource.usageScore = normalized.value.usageScore
    resource.notes = normalized.value.notes
    await resource.save()
    await recordAdminActivity({
      actor: req.user,
      action: 'resource-updated',
      description: `Updated ${resource.type}: ${resource.name}`,
      targetType: 'resource',
      targetId: resource._id,
    })
    return res.json({ status: 'ok', resource })
  } catch (error) {
    return next(error)
  }
}

export async function deleteResource(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.resourceId)) {
      return res.status(400).json({ status: 'error', message: 'Resource ID is invalid.' })
    }
    const resource = await CampusResource.findById(req.params.resourceId)
    if (!resource) return res.status(404).json({ status: 'error', message: 'Campus resource not found.' })

    const [hasChildren, hasCleaningHistory, hasTasks, hasSchedule, isAssigned] = await Promise.all([
      CampusResource.exists({ parent: resource._id }),
      CleaningRecord.exists({ resource: resource._id }),
      CleaningTask.exists({ resource: resource._id }),
      CleaningSchedule.exists({ resource: resource._id }),
      User.exists({ assignedAreas: resource._id }),
    ])
    if (hasChildren) return res.status(409).json({ status: 'error', message: 'Remove or move this resource’s child locations before deleting it.' })
    if (hasCleaningHistory || hasTasks) return res.status(409).json({ status: 'error', message: 'This resource has cleaning history or tasks and cannot be deleted.' })
    if (hasSchedule) return res.status(409).json({ status: 'error', message: 'Disable or remove this resource schedule before deleting it.' })
    if (isAssigned) return res.status(409).json({ status: 'error', message: 'This resource is assigned to a contractor. Remove the assignment before deleting it.' })

    await resource.deleteOne()
    await recordAdminActivity({
      actor: req.user,
      action: 'resource-deleted',
      description: `Deleted ${resource.type}: ${resource.name}`,
      targetType: 'resource',
      targetId: resource._id,
    })
    return res.json({ status: 'ok', message: 'Campus resource deleted.' })
  } catch (error) {
    return next(error)
  }
}

export async function resourceQrCode(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.resourceId)) {
      return res.status(400).json({ status: 'error', message: 'Resource ID is invalid.' })
    }
    const resource = await CampusResource.findById(req.params.resourceId).select('resourceId name type')
    if (!resource) return res.status(404).json({ status: 'error', message: 'Campus resource not found.' })

    const qrValue = buildResourceQrUrl(resource.resourceId)
    const qrDataUrl = await QRCode.toDataURL(qrValue, {
      errorCorrectionLevel: 'H',
      margin: 1,
      width: 320,
    })
    return res.json({ status: 'ok', qrValue, qrDataUrl })
  } catch (error) {
    return next(error)
  }
}

export async function recentActivities(req, res, next) {
  try {
    const activities = await AdminActivity.find()
      .populate('actor', 'fullName role')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean()
    return res.json({ status: 'ok', activities })
  } catch (error) {
    return next(error)
  }
}
