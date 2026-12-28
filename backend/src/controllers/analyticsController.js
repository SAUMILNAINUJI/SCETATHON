import ExcelJS from 'exceljs'
import mongoose from 'mongoose'
import PDFDocument from 'pdfkit'
import CampusResource from '../models/CampusResource.js'
import Complaint from '../models/Complaint.js'
import { supervisorResourceIds } from '../utils/supervisorResourceScope.js'
import { buildAnalytics, buildReportRows } from '../services/hygieneAnalytics.js'

const reportTypes = new Set([
  'daily-cleaning',
  'monthly-cleaning',
  'worker-performance',
  'contractor-performance',
  'complaint-reports',
  'resource-hygiene',
])
const OPEN_COMPLAINT_STATUSES = ['open', 'assigned', 'in-progress']

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function isValidMonth(value) {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
}

function reportTitle(type) {
  return {
    'daily-cleaning': 'Daily cleaning report',
    'monthly-cleaning': 'Monthly cleaning report',
    'worker-performance': 'Worker performance report',
    'contractor-performance': 'Contractor performance report',
    'complaint-reports': 'Campus complaint report',
    'resource-hygiene': 'Resource hygiene report',
  }[type]
}

function safePdfText(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[^\x20-\xff]/g, '?')
}

async function createPdf(title, columns, rows, periodLabel) {
  const document = new PDFDocument({ size: 'A4', margin: 42, bufferPages: true })
  const chunks = []
  document.on('data', (chunk) => chunks.push(chunk))
  const finished = new Promise((resolve, reject) => {
    document.once('end', resolve)
    document.once('error', reject)
  })

  document.font('Helvetica-Bold').fontSize(18).fillColor('#075b43').text(safePdfText(title))
  document.moveDown(0.35)
  document.font('Helvetica').fontSize(9).fillColor('#62756a').text(`Generated ${new Date().toISOString()} · ${safePdfText(periodLabel)}`)
  document.moveDown(1)
  if (!rows.length) {
    document.fontSize(10).fillColor('#64736a').text('No records match this report period.')
  }
  rows.forEach((row, index) => {
    const estimatedHeight = 17 + columns.reduce((total, column) => {
      const value = safePdfText(row[column.key])
      return total + Math.max(12, Math.ceil(value.length / 88) * 11)
    }, 0)
    if (document.y + estimatedHeight > document.page.height - document.page.margins.bottom) document.addPage()
    document.font('Helvetica-Bold').fontSize(9).fillColor('#1e4633').text(`Record ${index + 1}`)
    columns.forEach((column) => {
      document.font('Helvetica').fontSize(8).fillColor('#52645a')
        .text(`${safePdfText(column.label)}: ${safePdfText(row[column.key])}`, { indent: 9, lineGap: 1 })
    })
    document.moveDown(0.35)
    document.strokeColor('#e5ece7').moveTo(document.page.margins.left, document.y)
      .lineTo(document.page.width - document.page.margins.right, document.y).stroke()
    document.moveDown(0.45)
  })
  document.end()
  await finished
  return Buffer.concat(chunks)
}

async function createWorkbook(title, columns, rows) {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'i-Swachh SCET'
  workbook.created = new Date()
  const sheet = workbook.addWorksheet(title.slice(0, 31))
  sheet.columns = columns.map((column) => ({
    header: column.label,
    key: column.key,
    width: Math.min(42, Math.max(14, column.label.length + 3)),
  }))
  sheet.addRows(rows.map((row) => Object.fromEntries(
    columns.map((column) => [column.key, row[column.key] ?? '']),
  )))
  sheet.views = [{ state: 'frozen', ySplit: 1 }]
  sheet.autoFilter = { from: 'A1', to: `${String.fromCharCode(64 + columns.length)}1` }
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF087F5B' } }
  sheet.eachRow((row, index) => {
    if (index > 1 && index % 2 === 0) {
      row.eachCell({ includeEmpty: true }, (cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F8F4' } }
      })
    }
  })
  const buffer = await workbook.xlsx.writeBuffer()
  return Buffer.from(buffer)
}

export async function analyticsDashboard(req, res, next) {
  try {
    return res.json({ status: 'ok', analytics: await buildAnalytics(req.user) })
  } catch (error) {
    return next(error)
  }
}

export async function complaintHotspots(req, res, next) {
  try {
    const limit = Number.parseInt(req.query.limit, 10) || 10
    if (limit < 1 || limit > 50) {
      return res.status(400).json({ status: 'error', message: 'Limit must be between 1 and 50.' })
    }

    const scopedIds = await supervisorResourceIds(req.user)
    const match = {
      createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
      linkedComplaint: null,
      ...(req.user.role === 'supervisor' && scopedIds
        ? { resource: { $in: scopedIds.map((id) => new mongoose.Types.ObjectId(id)) } }
        : {}),
    }
    const aggregates = await Complaint.aggregate([
      { $match: match },
      {
        $group: {
          _id: { resource: '$resource', category: '$category' },
          reports: { $sum: 1 },
          openReports: { $sum: { $cond: [{ $in: ['$status', OPEN_COMPLAINT_STATUSES] }, 1, 0] } },
          lastReportedAt: { $max: '$createdAt' },
        },
      },
      { $sort: { reports: -1 } },
      {
        $group: {
          _id: '$_id.resource',
          totalReports: { $sum: '$reports' },
          openReports: { $sum: '$openReports' },
          categories: { $push: { category: '$_id.category', count: '$reports' } },
          lastReportedAt: { $max: '$lastReportedAt' },
        },
      },
      { $sort: { totalReports: -1, lastReportedAt: -1 } },
      { $limit: limit },
    ])
    const resources = await CampusResource.find({ _id: { $in: aggregates.map(({ _id }) => _id) } })
      .select('name resourceId type parent')
      .populate('parent', 'name type')
      .lean()
    const resourcesById = new Map(resources.map((resource) => [resource._id.toString(), resource]))
    const hotspots = aggregates.flatMap((aggregate) => {
      const resource = resourcesById.get(aggregate._id.toString())
      if (!resource) return []
      return [{
        resource: {
          id: resource._id,
          name: resource.name,
          resourceId: resource.resourceId,
          type: resource.type,
          parent: resource.parent ? { name: resource.parent.name, type: resource.parent.type } : null,
        },
        totalReports: aggregate.totalReports,
        openReports: aggregate.openReports,
        categories: aggregate.categories.sort((left, right) => right.count - left.count),
        lastReportedAt: aggregate.lastReportedAt,
      }]
    })

    return res.json({
      status: 'ok',
      source: 'live-database',
      periodDays: 30,
      generatedAt: new Date(),
      hotspots,
    })
  } catch (error) {
    return next(error)
  }
}

export async function downloadAnalyticsReport(req, res, next) {
  try {
    const { type } = req.params
    const format = req.query.format
    if (!reportTypes.has(type)) {
      return res.status(400).json({ status: 'error', message: 'Choose a supported analytics report.' })
    }
    if (!['pdf', 'xlsx'].includes(format)) {
      return res.status(400).json({ status: 'error', message: 'Choose PDF or Excel format.' })
    }
    const today = new Date().toISOString().slice(0, 10)
    const selectedDate = req.query.date ?? today
    const selectedMonth = req.query.month ?? today.slice(0, 7)
    if (type === 'daily-cleaning' && !isValidDate(selectedDate)) {
      return res.status(400).json({ status: 'error', message: 'Choose a valid daily report date.' })
    }
    if (['monthly-cleaning', 'complaint-reports'].includes(type) && !isValidMonth(selectedMonth)) {
      return res.status(400).json({ status: 'error', message: 'Choose a valid report month.' })
    }

    const reportOptions = { date: selectedDate, month: selectedMonth }
    const { columns, rows } = await buildReportRows(req.user, type, reportOptions)
    const title = reportTitle(type)
    const periodLabel = type === 'daily-cleaning'
      ? selectedDate
      : ['monthly-cleaning', 'complaint-reports'].includes(type)
        ? selectedMonth
        : 'Last 30 days'
    const filename = `${type}-${periodLabel}.${format}`
    const content = format === 'pdf'
      ? await createPdf(title, columns, rows, periodLabel)
      : await createWorkbook(title, columns, rows)

    res.set({
      'Content-Type': format === 'pdf'
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': content.length,
      'Cache-Control': 'private, no-store',
    })
    return res.send(content)
  } catch (error) {
    return next(error)
  }
}
