import bcrypt from 'bcrypt'
import StaffImport from '../models/StaffImport.js'
import User from '../models/User.js'
import { recordAdminActivity } from '../utils/adminActivity.js'
import { normalizeStaffFields, STAFF_ROLES } from '../utils/staffValidation.js'

const IMPORT_LIMIT = 50
const BCRYPT_ROUNDS = 12
const ALLOWED_FIELDS = new Set(['fullName', 'email', 'role', 'employeeId', 'phone'])

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function safeFileName(value) {
  if (typeof value !== 'string') return 'staff-import.json'
  const name = value.split(/[\\/]/).pop().replace(/[\x00-\x1f]/g, '').trim().slice(0, 120)
  return name || 'staff-import.json'
}

async function validateRecords(records) {
  if (!Array.isArray(records)) {
    return { totalRows: 1, validRecords: [], rowErrors: [{ row: 1, messages: ['The JSON file must contain an array of staff records.'] }] }
  }
  if (records.length > IMPORT_LIMIT) {
    return {
      totalRows: records.length,
      validRecords: [],
      rowErrors: [{ row: 1, messages: [`A single import can contain at most ${IMPORT_LIMIT} records.`] }],
    }
  }

  const validRecords = []
  const rowErrors = []
  const seenEmails = new Map()
  const seenEmployeeIds = new Map()

  records.forEach((record, index) => {
    const row = index + 1
    const messages = []
    if (!isRecord(record)) {
      rowErrors.push({ row, messages: ['Each row must be a JSON object.'] })
      return
    }

    const unsupported = Object.keys(record).filter((key) => !ALLOWED_FIELDS.has(key))
    if (unsupported.length) messages.push(`Unsupported field${unsupported.length > 1 ? 's' : ''}: ${unsupported.join(', ')}.`)
    const required = ['fullName', 'email', 'role', 'employeeId']
    const missing = required.filter((key) => typeof record[key] !== 'string' || !record[key].trim())
    if (missing.length) messages.push(`Required fields missing: ${missing.join(', ')}.`)

    const normalized = normalizeStaffFields(record, { creating: true })
    if (normalized.error && !messages.includes(normalized.error)) messages.push(normalized.error)
    if (!STAFF_ROLES.includes(record.role) && normalized.error !== 'Choose worker, contractor, or supervisor.') {
      messages.push('Choose worker, contractor, or supervisor.')
    }

    if (normalized.value) {
      const { fullName, email, role, employeeId, phone } = normalized.value
      if (!employeeId) messages.push('Employee ID is required for imported staff.')
      if (seenEmails.has(email)) messages.push(`Email duplicates row ${seenEmails.get(email)} in this file.`)
      else seenEmails.set(email, row)
      if (employeeId && seenEmployeeIds.has(employeeId)) {
        messages.push(`Employee ID duplicates row ${seenEmployeeIds.get(employeeId)} in this file.`)
      } else if (employeeId) {
        seenEmployeeIds.set(employeeId, row)
      }
      if (!messages.length) validRecords.push({ row, fullName, email, role, employeeId, phone })
    }

    if (messages.length) rowErrors.push({ row, messages })
  })

  if (!validRecords.length) return { totalRows: records.length, validRecords, rowErrors }

  const [existingEmails, existingEmployeeIds] = await Promise.all([
    User.find({ email: { $in: validRecords.map(({ email }) => email) } }).select('email').lean(),
    User.find({ employeeId: { $in: validRecords.map(({ employeeId }) => employeeId) } }).select('employeeId').lean(),
  ])
  const emails = new Set(existingEmails.map(({ email }) => email))
  const employeeIds = new Set(existingEmployeeIds.map(({ employeeId }) => employeeId))
  const existingRecords = new Set()
  for (const record of validRecords) {
    const messages = []
    if (emails.has(record.email)) messages.push('Email already exists in the system.')
    if (employeeIds.has(record.employeeId)) messages.push('Employee ID already exists in the system.')
    if (messages.length) {
      rowErrors.push({ row: record.row, messages })
      existingRecords.add(record.row)
    }
  }

  return {
    totalRows: records.length,
    validRecords: validRecords.filter(({ row }) => !existingRecords.has(row)),
    rowErrors: rowErrors.sort((left, right) => left.row - right.row),
  }
}

function validationResponse(result) {
  return {
    totalRows: result.totalRows,
    validCount: result.validRecords.length,
    failedCount: Math.max(result.totalRows - result.validRecords.length, result.rowErrors.length),
    validRecords: result.validRecords,
    rowErrors: result.rowErrors,
  }
}

function duplicateError(error) {
  const fields = Object.keys(error.keyPattern || error.keyValue || {})
  if (fields.includes('employeeId')) return 'Employee ID already exists in the system.'
  if (fields.includes('email')) return 'Email already exists in the system.'
  return 'A unique staff field already exists in the system.'
}

export async function previewStaffImport(req, res, next) {
  try {
    if (!Array.isArray(req.body?.records) || req.body.records.length === 0) {
      return res.status(400).json({ status: 'error', message: 'Choose a JSON array containing at least one staff record.' })
    }
    const result = await validateRecords(req.body.records)
    return res.json({ status: 'ok', preview: validationResponse(result) })
  } catch (error) {
    return next(error)
  }
}

export async function importStaffRecords(req, res, next) {
  try {
    if (!Array.isArray(req.body?.records) || req.body.records.length === 0) {
      return res.status(400).json({ status: 'error', message: 'Choose a JSON array containing at least one staff record.' })
    }
    const initialPassword = req.body.initialPassword
    if (typeof initialPassword !== 'string' || initialPassword.length < 10 || Buffer.byteLength(initialPassword, 'utf8') > 72) {
      return res.status(400).json({ status: 'error', message: 'Set an initial password of at least 10 characters and no more than 72 bytes.' })
    }

    const result = await validateRecords(req.body.records)
    const passwordHash = result.validRecords.length
      ? await bcrypt.hash(initialPassword, BCRYPT_ROUNDS)
      : null
    const rowErrors = [...result.rowErrors]
    const importedRecords = []
    const roleCounts = { worker: 0, contractor: 0, supervisor: 0 }

    for (const record of result.validRecords) {
      try {
        await User.create({
          fullName: record.fullName,
          email: record.email,
          role: record.role,
          employeeId: record.employeeId,
          phone: record.phone,
          status: 'active',
          passwordHash,
        })
        importedRecords.push(record.row)
        roleCounts[record.role] += 1
      } catch (error) {
        if (error?.code !== 11000) return next(error)
        rowErrors.push({ row: record.row, messages: [duplicateError(error)] })
      }
    }

    rowErrors.sort((left, right) => left.row - right.row)
    const importedRows = importedRecords.length
    const failedRows = Math.max(0, result.totalRows - importedRows)
    const history = await StaffImport.create({
      fileName: safeFileName(req.body.fileName),
      importedBy: req.user._id,
      totalRows: result.totalRows,
      importedRows,
      failedRows,
      status: failedRows === 0 ? 'completed' : importedRows === 0 ? 'failed' : 'partial',
      roleCounts,
      rowErrors,
    })
    await recordAdminActivity({
      actor: req.user,
      action: 'staff-imported',
      description: `Imported ${importedRows} staff account${importedRows === 1 ? '' : 's'}; ${failedRows} row${failedRows === 1 ? '' : 's'} failed.`,
      targetType: 'staff',
    })

    return res.status(importedRows ? 201 : 422).json({
      status: importedRows ? 'ok' : 'error',
      message: importedRows ? 'Staff import finished.' : 'No staff accounts were imported.',
      summary: { totalRows: result.totalRows, importedRows, failedRows, roleCounts },
      rowErrors,
      historyId: history._id,
    })
  } catch (error) {
    return next(error)
  }
}

export async function listStaffImports(req, res, next) {
  try {
    const page = Number.parseInt(req.query.page, 10) || 1
    const limit = Number.parseInt(req.query.limit, 10) || 20
    if (page < 1 || limit < 1 || limit > 50) {
      return res.status(400).json({ status: 'error', message: 'Page must be positive and limit must be between 1 and 50.' })
    }

    const [imports, total] = await Promise.all([
      StaffImport.find()
        .populate('importedBy', 'fullName role')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      StaffImport.countDocuments(),
    ])
    return res.json({ status: 'ok', imports, pagination: { page, limit, total, pages: Math.ceil(total / limit) } })
  } catch (error) {
    return next(error)
  }
}
