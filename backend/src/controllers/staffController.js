import bcrypt from 'bcrypt'
import mongoose from 'mongoose'
import User, { USER_STATUSES } from '../models/User.js'
import CampusResource from '../models/CampusResource.js'
import CleaningRecord from '../models/CleaningRecord.js'
import CleaningTask from '../models/CleaningTask.js'
import { recordAdminActivity } from '../utils/adminActivity.js'
import { normalizeStaffFields, STAFF_ROLES } from '../utils/staffValidation.js'
const BCRYPT_ROUNDS = 12

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function readPage(query) {
  const page = Number.parseInt(query.page ?? '1', 10)
  const limit = Number.parseInt(query.limit ?? '10', 10)
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    return null
  }
  return { page, limit }
}

function serializeStaff(user) {
  return {
    id: user._id.toString(),
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    status: user.status,
    phone: user.phone ?? '',
    employeeId: user.employeeId ?? '',
    contractor: user.contractor
      ? {
          id: user.contractor._id.toString(),
          fullName: user.contractor.fullName,
          email: user.contractor.email,
        }
      : null,
    assignedAreas: (user.assignedAreas ?? []).map((area) => ({
      id: area._id.toString(),
      resourceId: area.resourceId,
      name: area.name,
      type: area.type,
    })),
    createdAt: user.createdAt,
  }
}

async function validateAssignments(fields) {
  let contractor = null
  if (fields.contractorId) {
    contractor = await User.findOne({
      _id: fields.contractorId,
      role: 'contractor',
      status: 'active',
    }).select('_id')
    if (!contractor) return { error: 'Choose an active contractor account.' }
  }

  let assignedAreas = []
  if (fields.assignedAreaIds.length) {
    assignedAreas = await CampusResource.find({
      _id: { $in: fields.assignedAreaIds },
      type: { $in: ['block', 'floor', 'classroom', 'washroom', 'laboratory', 'facility'] },
    }).select('_id')
    if (assignedAreas.length !== fields.assignedAreaIds.length) {
      return { error: 'Choose existing campus areas. Buildings cannot be assigned directly.' }
    }
  }

  return {
    value: {
      contractor: contractor?._id,
      assignedAreas: assignedAreas.map((area) => area._id),
    },
  }
}

export async function listStaff(req, res, next) {
  try {
    const pageInfo = readPage(req.query)
    if (!pageInfo) return res.status(400).json({ status: 'error', message: 'Page must be positive and limit must be between 1 and 100.' })
    if (req.query.role && !STAFF_ROLES.includes(req.query.role)) {
      return res.status(400).json({ status: 'error', message: 'Choose a staff role.' })
    }
    if (req.query.status && !USER_STATUSES.includes(req.query.status)) {
      return res.status(400).json({ status: 'error', message: 'Choose a valid account status.' })
    }
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : ''
    if (search.length > 100) return res.status(400).json({ status: 'error', message: 'Search must be 100 characters or fewer.' })

    const filter = { role: req.query.role || { $in: STAFF_ROLES } }
    if (req.query.status) filter.status = req.query.status
    if (search) {
      const expression = new RegExp(escapeRegex(search), 'i')
      filter.$or = [{ fullName: expression }, { email: expression }, { employeeId: expression }]
    }

    const [staff, total] = await Promise.all([
      User.find(filter)
        .populate('contractor', 'fullName email')
        .populate('assignedAreas', 'resourceId name type')
        .sort({ createdAt: -1 })
        .skip((pageInfo.page - 1) * pageInfo.limit)
        .limit(pageInfo.limit)
        .lean(),
      User.countDocuments(filter),
    ])

    return res.json({
      status: 'ok',
      staff: staff.map(serializeStaff),
      pagination: { ...pageInfo, total, pages: Math.ceil(total / pageInfo.limit) },
    })
  } catch (error) {
    return next(error)
  }
}

export async function createStaff(req, res, next) {
  try {
    const normalized = normalizeStaffFields(req.body, { creating: true })
    if (normalized.error) return res.status(400).json({ status: 'error', message: normalized.error })
    const { password } = req.body
    if (typeof password !== 'string' || password.length < 10 || Buffer.byteLength(password, 'utf8') > 72) {
      return res.status(400).json({ status: 'error', message: 'Initial password must be 10–72 bytes long.' })
    }

    const assignments = await validateAssignments(normalized.value)
    if (assignments.error) return res.status(400).json({ status: 'error', message: assignments.error })

    const { contractorId, assignedAreaIds, ...staffFields } = normalized.value
    const user = await User.create({
      ...staffFields,
      ...assignments.value,
      passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS),
      status: 'active',
    })
    await recordAdminActivity({
      actor: req.user,
      action: 'staff-created',
      description: `Added ${user.role}: ${user.fullName}`,
      targetType: 'staff',
      targetId: user._id,
    })

    const populated = await User.findById(user._id)
      .populate('contractor', 'fullName email')
      .populate('assignedAreas', 'resourceId name type')
      .lean()
    return res.status(201).json({ status: 'ok', staff: serializeStaff(populated) })
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ status: 'error', message: 'An account with that email or employee ID already exists.' })
    return next(error)
  }
}

export async function updateStaff(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.staffId)) return res.status(400).json({ status: 'error', message: 'Staff ID is invalid.' })
    const user = await User.findOne({ _id: req.params.staffId, role: { $in: STAFF_ROLES } })
    if (!user) return res.status(404).json({ status: 'error', message: 'Staff account not found.' })

    const normalized = normalizeStaffFields(req.body, { currentRole: user.role })
    if (normalized.error) return res.status(400).json({ status: 'error', message: normalized.error })
    if (req.body.role && req.body.role !== user.role) {
      return res.status(400).json({ status: 'error', message: 'Staff roles cannot be changed here.' })
    }
    const assignments = await validateAssignments(normalized.value)
    if (assignments.error) return res.status(400).json({ status: 'error', message: assignments.error })

    const { contractorId, assignedAreaIds, ...staffFields } = normalized.value
    Object.assign(user, staffFields, assignments.value)
    await user.save()
    await recordAdminActivity({
      actor: req.user,
      action: 'staff-updated',
      description: `Updated ${user.role}: ${user.fullName}`,
      targetType: 'staff',
      targetId: user._id,
    })

    const populated = await User.findById(user._id)
      .populate('contractor', 'fullName email')
      .populate('assignedAreas', 'resourceId name type')
      .lean()
    return res.json({ status: 'ok', staff: serializeStaff(populated) })
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ status: 'error', message: 'An account with that email or employee ID already exists.' })
    return next(error)
  }
}

export async function staffPerformance(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.staffId)) return res.status(400).json({ status: 'error', message: 'Staff ID is invalid.' })
    const staff = await User.findOne({ _id: req.params.staffId, role: { $in: STAFF_ROLES } }).select('fullName role employeeId')
    if (!staff) return res.status(404).json({ status: 'error', message: 'Staff account not found.' })

    const [completedTasks, cleaningSummary, recentCleaning] = await Promise.all([
      CleaningTask.countDocuments({ assignedWorker: staff._id, status: 'completed' }),
      CleaningRecord.aggregate([
        { $match: { performedBy: staff._id, hygieneScore: { $type: 'number' } } },
        { $group: { _id: null, averageScore: { $avg: '$hygieneScore' }, records: { $sum: 1 } } },
      ]),
      CleaningRecord.find({ performedBy: staff._id })
        .populate('resource', 'name resourceId type')
        .sort({ completedAt: -1 })
        .limit(10)
        .lean(),
    ])

    return res.json({
      status: 'ok',
      performance: {
        staff: { id: staff.id, fullName: staff.fullName, role: staff.role, employeeId: staff.employeeId ?? '' },
        completedTasks,
        averageHygieneScore: cleaningSummary[0]?.averageScore == null
          ? null
          : Math.round(cleaningSummary[0].averageScore * 10) / 10,
        recordedCleanings: cleaningSummary[0]?.records ?? 0,
        recentCleaning,
      },
    })
  } catch (error) {
    return next(error)
  }
}
