import mongoose from 'mongoose'
import CampusResource from '../models/CampusResource.js'
import CleaningRecord from '../models/CleaningRecord.js'
import CleaningTask from '../models/CleaningTask.js'
import Complaint from '../models/Complaint.js'
import User from '../models/User.js'
import { supervisorResourceIds } from '../utils/supervisorResourceScope.js'

const LEAF_RESOURCE_TYPES = new Set(['classroom', 'washroom', 'laboratory', 'facility'])
const OPEN_COMPLAINT_STATUSES = ['open', 'assigned', 'in-progress']
const OPEN_TASK_STATUSES = ['scheduled', 'pending', 'in-progress', 'pending-verification', 're-clean-required']
const DAY_MS = 24 * 60 * 60 * 1000

function utcDayStart(date) {
  const start = new Date(date)
  start.setUTCHours(0, 0, 0, 0)
  return start
}

function dateKey(date) {
  return date.toISOString().slice(0, 10)
}

function round(value, places = 1) {
  const scale = 10 ** places
  return Math.round(value * scale) / scale
}

function dateBuckets(count, unit, now) {
  const current = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  if (unit === 'month') current.setUTCDate(1)
  const buckets = []
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = new Date(current)
    if (unit === 'day') date.setUTCDate(date.getUTCDate() - offset)
    else date.setUTCMonth(date.getUTCMonth() - offset)
    buckets.push(date)
  }
  return buckets
}

function bucketLabel(date, unit) {
  return unit === 'day'
    ? dateKey(date)
    : `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

function mongoDate(format, field) {
  return { $dateToString: { format, date: field, timezone: 'UTC' } }
}

export function calculateHygieneScore({ scheduledTasks, completedTasks, averageVerifiedRating, complaintCount }) {
  if (!scheduledTasks || !Number.isFinite(averageVerifiedRating)) return null
  const onTimeScore = 100 * Math.min(completedTasks / scheduledTasks, 1)
  const ratingScore = Math.max(0, Math.min(averageVerifiedRating, 100))
  const complaintScore = Math.max(0, 100 - (20 * Math.max(complaintCount, 0)))
  return round((0.40 * onTimeScore) + (0.30 * ratingScore) + (0.30 * complaintScore))
}

export function calculateStaffScore({ onTimeRate, firstTimeApprovalRate, averageRating }) {
  if (!Number.isFinite(onTimeRate) || !Number.isFinite(firstTimeApprovalRate) || !Number.isFinite(averageRating)) {
    return null
  }
  const onTime = Math.max(0, Math.min(onTimeRate, 100))
  const firstTime = Math.max(0, Math.min(firstTimeApprovalRate, 100))
  const rating = Math.max(0, Math.min(averageRating, 100))
  return round((0.50 * onTime) + (0.30 * firstTime) + (0.20 * rating))
}

function resourceMetricsFor(resource, taskMetrics, recordMetrics, complaintMetrics) {
  const key = resource._id.toString()
  const tasks = taskMetrics.get(key) || { scheduled: 0, completed: 0, pending: 0 }
  const records = recordMetrics.get(key) || { average: null, scored: 0 }
  const complaintCount = complaintMetrics.get(key) || 0
  return {
    resourceId: resource.resourceId,
    name: resource.name,
    type: resource.type,
    totalScheduled: tasks.scheduled,
    completedCleaning: tasks.completed,
    pendingCleaning: tasks.pending,
    complaintCount,
    hygieneScore: calculateHygieneScore({
      scheduledTasks: tasks.scheduled,
      completedTasks: tasks.completed,
      averageVerifiedRating: records.average,
      complaintCount,
    }),
    averageVerifiedRating: records.average == null ? null : round(records.average),
    verifiedRatings: records.scored,
  }
}

async function getResourceAggregates(resourceIds, from, now) {
  const scopedResourceFilter = resourceIds ? { resource: { $in: resourceIds } } : {}
  const [resources, taskGroups, recordGroups, complaintGroups, openComplaintGroups] = await Promise.all([
    CampusResource.find({
      ...((resourceIds && resourceIds.length) ? { _id: { $in: resourceIds } } : resourceIds ? { _id: { $in: [] } } : {}),
    }).select('_id name resourceId type parent').lean(),
    CleaningTask.aggregate([
      { $match: { ...scopedResourceFilter, scheduledAt: { $gte: from, $lte: now }, status: { $ne: 'cancelled' } } },
      { $group: {
        _id: '$resource',
        scheduled: { $sum: 1 },
        completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
        pending: { $sum: { $cond: [{ $in: ['$status', OPEN_TASK_STATUSES] }, 1, 0] } },
      } },
    ]),
    CleaningRecord.aggregate([
      { $match: { ...scopedResourceFilter, completedAt: { $gte: from, $lte: now }, hygieneScore: { $type: 'number' } } },
      { $group: { _id: '$resource', average: { $avg: '$hygieneScore' }, scored: { $sum: 1 } } },
    ]),
    Complaint.aggregate([
      { $match: { ...scopedResourceFilter, createdAt: { $gte: from, $lte: now } } },
      { $group: { _id: '$resource', count: { $sum: 1 } } },
    ]),
    Complaint.aggregate([
      { $match: { ...scopedResourceFilter, status: { $in: OPEN_COMPLAINT_STATUSES }, linkedComplaint: null } },
      { $group: { _id: '$resource', count: { $sum: 1 } } },
    ]),
  ])
  return {
    resources,
    taskMetrics: new Map(taskGroups.map((row) => [row._id.toString(), row])),
    recordMetrics: new Map(recordGroups.map((row) => [row._id.toString(), row])),
    complaintMetrics: new Map(complaintGroups.map((row) => [row._id.toString(), row.count])),
    openComplaintMetrics: new Map(openComplaintGroups.map((row) => [row._id.toString(), row.count])),
  }
}

function indexChildren(resources) {
  const children = new Map()
  resources.forEach((resource) => {
    const parentKey = resource.parent?.toString()
    if (!parentKey) return
    const group = children.get(parentKey) || []
    group.push(resource)
    children.set(parentKey, group)
  })
  return children
}

function descendantResourceIds(root, children) {
  const ids = []
  const stack = [root]
  while (stack.length) {
    const current = stack.pop()
    ids.push(current._id.toString())
    stack.push(...(children.get(current._id.toString()) || []))
  }
  return ids
}

function getNodeHistory(nodeIds, historyGroups, buckets) {
  const included = new Set(nodeIds)
  const dailyScores = new Map()
  historyGroups.forEach((row) => {
    if (!included.has(row._id.resource.toString())) return
    const existing = dailyScores.get(row._id.day) || { total: 0, count: 0 }
    if (row.average != null) {
      existing.total += row.average * row.count
      existing.count += row.count
    }
    dailyScores.set(row._id.day, existing)
  })
  return buckets.map((date) => {
    const key = dateKey(date)
    const score = dailyScores.get(key)
    return { date: key, hygieneScore: score?.count ? round(score.total / score.count) : null }
  })
}

async function getHeatmap(resources, aggregates, resourceIds, now) {
  const scopeFilter = resourceIds ? { resource: { $in: resourceIds } } : {}
  const historyStart = utcDayStart(new Date(now.getTime() - 6 * DAY_MS))
  const [historyGroups, historyTasks, historyComplaints] = await Promise.all([
    CleaningRecord.aggregate([
      { $match: { ...scopeFilter, completedAt: { $gte: historyStart, $lte: now }, hygieneScore: { $type: 'number' } } },
      { $group: { _id: { resource: '$resource', day: mongoDate('%Y-%m-%d', '$completedAt') }, average: { $avg: '$hygieneScore' }, count: { $sum: 1 } } },
    ]),
    CleaningTask.aggregate([
      { $match: { ...scopeFilter, completedAt: { $gte: historyStart, $lte: now }, status: 'completed' } },
      { $group: { _id: { resource: '$resource', day: mongoDate('%Y-%m-%d', '$completedAt') }, completed: { $sum: 1 } } },
    ]),
    Complaint.aggregate([
      { $match: { ...scopeFilter, createdAt: { $gte: historyStart, $lte: now }, status: { $in: OPEN_COMPLAINT_STATUSES }, linkedComplaint: null } },
      { $group: { _id: { resource: '$resource', day: mongoDate('%Y-%m-%d', '$createdAt') }, count: { $sum: 1 } } },
    ]),
  ])
  const children = indexChildren(resources)
  const leaves = resources.filter((resource) => LEAF_RESOURCE_TYPES.has(resource.type))
  const leafIds = new Set(leaves.map((resource) => resource._id.toString()))
  const resourcesById = new Map(resources.map((resource) => [resource._id.toString(), resource]))

  // For supervisors assigned directly to floors, fetch ancestor block/building metadata
  // while keeping all aggregated counts strictly limited to their scoped resources.
  const allMetaById = new Map(resourcesById)
  const missingParentIds = [...new Set(
    resources
      .map((resource) => resource.parent?.toString())
      .filter((parentId) => parentId && !allMetaById.has(parentId)),
  )]
  if (missingParentIds.length) {
    const parentDocs = await CampusResource.find({ _id: { $in: missingParentIds } }).select('_id name resourceId type parent').lean()
    const grandParentIds = []
    parentDocs.forEach((doc) => {
      allMetaById.set(doc._id.toString(), doc)
      if (doc.parent && !allMetaById.has(doc.parent.toString())) grandParentIds.push(doc.parent.toString())
    })
    if (grandParentIds.length) {
      const grandDocs = await CampusResource.find({ _id: { $in: [...new Set(grandParentIds)] } }).select('_id name resourceId type parent').lean()
      grandDocs.forEach((doc) => allMetaById.set(doc._id.toString(), doc))
    }
  }

  const displayNodeMap = new Map()
  resources
    .filter((resource) => ['building', 'block'].includes(resource.type))
    .forEach((resource) => displayNodeMap.set(resource._id.toString(), resource))

  // Ensure parent blocks of assigned floors appear on the supervisor's heatmap
  resources
    .filter((resource) => resource.type === 'floor')
    .forEach((floor) => {
      const parentId = floor.parent?.toString()
      if (!parentId || displayNodeMap.has(parentId)) return
      const parentBlock = allMetaById.get(parentId)
      if (parentBlock && parentBlock.type === 'block') {
        displayNodeMap.set(parentId, parentBlock)
        const gpId = parentBlock.parent?.toString()
        const grandBuilding = gpId ? allMetaById.get(gpId) : null
        if (grandBuilding && grandBuilding.type === 'building' && !displayNodeMap.has(gpId)) {
          displayNodeMap.set(gpId, grandBuilding)
        }
      }
    })

  // Ensure every display node can index into its scoped children (even ancestor blocks added above)
  const displayChildren = new Map(children)
  displayNodeMap.forEach((node) => {
    const nodeId = node._id.toString()
    const parentId = node.parent?.toString()
    if (parentId && displayNodeMap.has(parentId)) {
      const existing = displayChildren.get(parentId) || []
      if (!existing.some((child) => child._id.toString() === nodeId)) {
        displayChildren.set(parentId, [...existing, node])
      }
    }
  })
  resources
    .filter((resource) => resource.type === 'floor')
    .forEach((floor) => {
      const parentId = floor.parent?.toString()
      if (parentId && displayNodeMap.has(parentId)) {
        const existing = displayChildren.get(parentId) || []
        if (!existing.some((child) => child._id.toString() === floor._id.toString())) {
          displayChildren.set(parentId, [...existing, floor])
        }
      }
    })

  const historyBuckets = dateBuckets(7, 'day', now)
  const nodes = [...displayNodeMap.values()]
    .sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name))
    .map((resource) => {
      const allIds = descendantResourceIds(resource, displayChildren)
      const scopedAllIds = allIds.filter((id) => resourcesById.has(id))
      const ids = scopedAllIds.filter((id) => leafIds.has(id))
      const scopedTaskCount = ids.reduce((count, id) => count + (aggregates.taskMetrics.get(id)?.scheduled || 0), 0)
      const completedCleaning = ids.reduce((count, id) => count + (aggregates.taskMetrics.get(id)?.completed || 0), 0)
      const pendingCleaning = ids.reduce((count, id) => count + (aggregates.taskMetrics.get(id)?.pending || 0), 0)
      const openComplaints = scopedAllIds.reduce((count, id) => count + (aggregates.openComplaintMetrics.get(id) || 0), 0)
      const totalComplaints = scopedAllIds.reduce((count, id) => count + (aggregates.complaintMetrics.get(id) || 0), 0)
      const directOpenComplaints = aggregates.openComplaintMetrics.get(resource._id.toString()) || 0
      const directTotalComplaints = aggregates.complaintMetrics.get(resource._id.toString()) || 0
      const blockResources = ids
        .map((id) => {
          const target = resourcesById.get(id)
          if (!target) return null
          const metrics = resourceMetricsFor(target, aggregates.taskMetrics, aggregates.recordMetrics, aggregates.complaintMetrics)
          const floor = target.parent ? allMetaById.get(target.parent.toString()) : null
          return {
            id,
            resourceId: target.resourceId,
            name: target.name,
            type: target.type,
            floorName: floor?.name || '',
            openComplaints: aggregates.openComplaintMetrics.get(id) || 0,
            complaintCount: metrics.complaintCount,
            completedCleaning: metrics.completedCleaning,
            pendingCleaning: metrics.pendingCleaning,
            totalScheduled: metrics.totalScheduled,
            hygieneScore: metrics.hygieneScore,
          }
        })
        .filter(Boolean)
        .sort((a, b) => b.openComplaints - a.openComplaints || b.complaintCount - a.complaintCount || a.name.localeCompare(b.name))
      const scoredResources = blockResources
        .map((item) => item.hygieneScore)
        .filter((score) => score != null)
      const dailyHistory = getNodeHistory(ids, historyGroups, historyBuckets)
      const completedByDay = new Map(historyTasks
        .filter((row) => ids.includes(row._id.resource.toString()))
        .map((row) => [row._id.day, row.completed]))
      const complaintsByDay = new Map(historyComplaints
        .filter((row) => scopedAllIds.includes(row._id.resource.toString()))
        .map((row) => [row._id.day, row.count]))
      const parentBuilding = resource.type === 'block' && resource.parent
        ? allMetaById.get(resource.parent.toString())
        : null
      return {
        id: resource._id.toString(),
        resourceId: resource.resourceId,
        name: resource.name,
        type: resource.type,
        parentId: resource.parent?.toString() || null,
        buildingName: parentBuilding?.name || '',
        totalResources: ids.length,
        totalScheduled: scopedTaskCount,
        completedCleaning,
        pendingCleaning,
        openComplaints,
        totalComplaints,
        directOpenComplaints,
        directTotalComplaints,
        complaintLevel: openComplaints >= 3 ? 'high' : openComplaints >= 1 ? 'medium' : 'low',
        resources: blockResources,
        hygieneScore: scoredResources.length ? round(scoredResources.reduce((sum, score) => sum + score, 0) / scoredResources.length) : null,
        historicalPerformance: dailyHistory.map((item) => ({
          ...item,
          completed: completedByDay.get(item.date) || 0,
          openComplaints: complaintsByDay.get(item.date) || 0,
        })),
      }
    })
  return nodes
}

async function getTrendSeries(resourceIds, now, unit) {
  const dayUnit = unit === 'day'
  const buckets = dayUnit ? dateBuckets(14, 'day', now) : dateBuckets(12, 'month', now)
  const start = buckets[0]
  const end = now
  const taskField = dayUnit ? '$scheduledAt' : '$scheduledAt'
  const format = dayUnit ? '%Y-%m-%d' : '%Y-%m'
  const scopeFilter = resourceIds ? { resource: { $in: resourceIds } } : {}
  const [scheduledGroups, completedGroups, complaintGroups] = await Promise.all([
    CleaningTask.aggregate([
      { $match: { ...scopeFilter, scheduledAt: { $gte: start, $lte: end }, status: { $ne: 'cancelled' } } },
      { $group: { _id: mongoDate(format, taskField), scheduled: { $sum: 1 } } },
    ]),
    CleaningTask.aggregate([
      { $match: { ...scopeFilter, completedAt: { $gte: start, $lte: end }, status: 'completed' } },
      { $group: { _id: mongoDate(format, '$completedAt'), completed: { $sum: 1 } } },
    ]),
    Complaint.aggregate([
      { $match: { ...scopeFilter, createdAt: { $gte: start, $lte: end } } },
      { $group: { _id: mongoDate(format, '$createdAt'), complaints: { $sum: 1 } } },
    ]),
  ])
  const scheduledByBucket = new Map(scheduledGroups.map((row) => [row._id, row.scheduled]))
  const completedByBucket = new Map(completedGroups.map((row) => [row._id, row.completed]))
  const complaintsByBucket = new Map(complaintGroups.map((row) => [row._id, row.complaints]))
  return buckets.map((date) => {
    const key = bucketLabel(date, unit)
    return {
      period: key,
      label: dayUnit
        ? new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' }).format(date)
        : new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' }).format(date),
      scheduled: scheduledByBucket.get(key) || 0,
      completed: completedByBucket.get(key) || 0,
      complaints: complaintsByBucket.get(key) || 0,
    }
  })
}

async function getPerformance(resourceIds, from, now) {
  const scopeFilter = resourceIds ? { resource: { $in: resourceIds } } : {}
  const [workerGroups, contractorGroups, complaintGroups, resolutionGroups] = await Promise.all([
    CleaningTask.aggregate([
      { $match: { ...scopeFilter, scheduledAt: { $gte: from, $lte: now }, assignedWorker: { $exists: true }, status: { $ne: 'cancelled' } } },
      { $group: {
        _id: '$assignedWorker',
        taskCount: { $sum: 1 },
        completedTasks: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
      } },
    ]),
    CleaningTask.aggregate([
      { $match: { ...scopeFilter, scheduledAt: { $gte: from, $lte: now }, assignedContractor: { $exists: true }, status: { $ne: 'cancelled' } } },
      { $group: {
        _id: '$assignedContractor',
        taskCount: { $sum: 1 },
        completedTasks: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
      } },
    ]),
    Complaint.aggregate([
      { $match: { ...scopeFilter, createdAt: { $gte: from, $lte: now } } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]),
    Complaint.aggregate([
      { $match: { ...scopeFilter, resolvedAt: { $gte: from, $lte: now }, status: { $in: ['resolved', 'closed'] } } },
      { $project: { resolutionHours: { $divide: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 3600000] }, cleanlinessRating: 1 } },
      { $group: { _id: null, averageHours: { $avg: '$resolutionHours' }, resolvedCount: { $sum: 1 }, averageRating: { $avg: '$cleanlinessRating' } } },
    ]),
  ])
  const workerIds = workerGroups.map((row) => row._id)
  const contractorIds = contractorGroups.map((row) => row._id)
  const [workers, contractors, workerRatings, contractorRatings] = await Promise.all([
    User.find({ _id: { $in: workerIds }, role: 'worker' }).select('fullName employeeId').lean(),
    User.find({ _id: { $in: contractorIds }, role: 'contractor' }).select('fullName employeeId').lean(),
    workerIds.length ? CleaningRecord.aggregate([
      { $match: { ...scopeFilter, performedBy: { $in: workerIds }, completedAt: { $gte: from, $lte: now }, hygieneScore: { $type: 'number' } } },
      { $group: { _id: '$performedBy', average: { $avg: '$hygieneScore' }, scored: { $sum: 1 } } },
    ]) : [],
    contractorIds.length ? CleaningRecord.aggregate([
      { $match: { ...scopeFilter, completedAt: { $gte: from, $lte: now }, hygieneScore: { $type: 'number' } } },
      { $lookup: { from: CleaningTask.collection.name, localField: 'task', foreignField: '_id', as: 'taskInfo' } },
      { $unwind: '$taskInfo' },
      { $match: { 'taskInfo.assignedContractor': { $in: contractorIds } } },
      { $group: { _id: '$taskInfo.assignedContractor', average: { $avg: '$hygieneScore' }, scored: { $sum: 1 } } },
    ]) : [],
  ])
  const workerRatingMap = new Map(workerRatings.map((row) => [row._id.toString(), row]))
  const contractorRatingMap = new Map(contractorRatings.map((row) => [row._id.toString(), row]))
  const workerMap = new Map(workers.map((row) => [row._id.toString(), row]))
  const contractorMap = new Map(contractors.map((row) => [row._id.toString(), row]))
  const performanceRows = (groups, people, ratings) => groups
    .map((row) => {
      const person = people.get(row._id.toString())
      const hygiene = ratings.get(row._id.toString())
      return person ? {
        id: person._id.toString(),
        name: person.fullName,
        employeeId: person.employeeId || '',
        taskCount: row.taskCount,
        completedTasks: row.completedTasks,
        completionPercent: row.taskCount ? round(row.completedTasks * 100 / row.taskCount) : null,
        averageHygieneScore: hygiene?.average == null ? null : round(hygiene.average),
        verifiedRatings: hygiene?.scored || 0,
      } : null
    })
    .filter(Boolean)
    .sort((a, b) => (b.completionPercent ?? -1) - (a.completionPercent ?? -1) || a.name.localeCompare(b.name))
  return {
    workers: performanceRows(workerGroups, workerMap, workerRatingMap),
    contractors: performanceRows(contractorGroups, contractorMap, contractorRatingMap),
    issueFrequency: complaintGroups
      .map((row) => ({ category: row._id, count: row.count }))
      .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category)),
    complaintResolution: {
      averageHours: resolutionGroups[0]?.averageHours == null ? null : round(resolutionGroups[0].averageHours, 2),
      resolvedCount: resolutionGroups[0]?.resolvedCount || 0,
      averageRating: resolutionGroups[0]?.averageRating == null ? null : round(resolutionGroups[0].averageRating, 1),
    },
  }
}

export async function buildAnalytics(user) {
  const now = new Date()
  const periodStart = utcDayStart(new Date(now.getTime() - 29 * DAY_MS))
  const rawResourceIds = await supervisorResourceIds(user)
  const resourceIds = rawResourceIds?.map((id) => id.toString()) ?? null
  const resourceObjectIds = resourceIds?.map((id) => new mongoose.Types.ObjectId(id)) ?? null
  const taskScope = resourceObjectIds ? { resource: { $in: resourceObjectIds } } : {}
  const complaintScope = resourceObjectIds ? { resource: { $in: resourceObjectIds } } : {}
  const [
    scheduledTasks,
    completedTasks,
    overdueTasks,
    totalComplaints,
    aggregates,
    dailyTrend,
    monthlyTrend,
    performance,
  ] = await Promise.all([
    CleaningTask.countDocuments({ ...taskScope, scheduledAt: { $gte: periodStart, $lte: now }, status: { $ne: 'cancelled' } }),
    CleaningTask.countDocuments({ ...taskScope, scheduledAt: { $gte: periodStart, $lte: now }, status: 'completed' }),
    CleaningTask.countDocuments({ ...taskScope, scheduledAt: { $lt: now }, status: { $in: OPEN_TASK_STATUSES } }),
    Complaint.countDocuments({ ...complaintScope, createdAt: { $gte: periodStart, $lte: now } }),
    getResourceAggregates(resourceObjectIds, periodStart, now),
    getTrendSeries(resourceObjectIds, now, 'day'),
    getTrendSeries(resourceObjectIds, now, 'month'),
    getPerformance(resourceObjectIds, periodStart, now),
  ])
  const leafResources = aggregates.resources.filter((resource) => LEAF_RESOURCE_TYPES.has(resource.type))
  const resourceHygiene = leafResources
    .map((resource) => resourceMetricsFor(resource, aggregates.taskMetrics, aggregates.recordMetrics, aggregates.complaintMetrics))
    .sort((a, b) => (b.hygieneScore ?? -1) - (a.hygieneScore ?? -1) || a.name.localeCompare(b.name))
  const scoredResources = resourceHygiene.filter((resource) => resource.hygieneScore != null)
  const heatmap = await getHeatmap(aggregates.resources, aggregates, resourceObjectIds, now)
  return {
    generatedAt: now.toISOString(),
    scope: resourceObjectIds ? 'assigned' : 'campus',
    period: { start: periodStart.toISOString(), end: now.toISOString(), days: 30 },
    metrics: {
      scheduledTasks,
      completedTasks,
      completionPercent: scheduledTasks ? round(completedTasks * 100 / scheduledTasks) : null,
      overdueTasks,
      totalComplaints,
      averageComplaintResolutionHours: performance.complaintResolution.averageHours,
      averageHygieneScore: scoredResources.length
        ? round(scoredResources.reduce((sum, resource) => sum + resource.hygieneScore, 0) / scoredResources.length)
        : null,
      resourcesWithScore: scoredResources.length,
      totalResources: leafResources.length,
    },
    scoreFormula: {
      completion: '40 × completed scheduled tasks ÷ scheduled tasks',
      verification: '40 × average supervisor-verified hygiene rating ÷ 100',
      complaints: '20 × (1 − min(complaints in 30 days ÷ 5, 1))',
      insufficientData: 'Unavailable until the resource has at least one scheduled task and one verified numeric hygiene rating.',
      bands: { green: '80–100', yellow: '50–79', red: '0–49' },
    },
    dailyTrend,
    monthlyTrend,
    workerPerformance: performance.workers,
    contractorPerformance: performance.contractors,
    complaintResolution: performance.complaintResolution,
    issueFrequency: performance.issueFrequency,
    resourceHygiene,
    heatmap,
  }
}

export async function buildReportRows(user, type, { date, month } = {}) {
  const rawResourceIds = await supervisorResourceIds(user)
  const resourceIds = rawResourceIds?.map((id) => id.toString()) ?? null
  const resourceObjectIds = resourceIds
    ? resourceIds.map((id) => new mongoose.Types.ObjectId(id))
    : null
  const resourceFilter = resourceObjectIds ? { resource: { $in: resourceObjectIds } } : {}
  const now = new Date()
  const periodStart = utcDayStart(new Date(now.getTime() - 29 * DAY_MS))
  const startOfSelectedDay = (value) => {
    const start = new Date(`${value}T00:00:00.000Z`)
    const end = new Date(start)
    end.setUTCDate(end.getUTCDate() + 1)
    return { start, end }
  }
  const monthRange = (value) => {
    const [year, selectedMonth] = value.split('-').map(Number)
    const start = new Date(Date.UTC(year, selectedMonth - 1, 1))
    return { start, end: new Date(Date.UTC(year, selectedMonth, 1)) }
  }
  const taskReport = async (range) => {
    const tasks = await CleaningTask.find({
      ...resourceFilter,
      scheduledAt: { $gte: range.start, $lt: range.end },
      status: { $ne: 'cancelled' },
    })
      .populate('resource', 'name resourceId')
      .populate('assignedWorker', 'fullName employeeId')
      .populate('assignedContractor', 'fullName employeeId')
      .sort({ scheduledAt: 1 })
      .lean()
    return tasks.map((task) => ({
      task: task.title,
      resource: task.resource?.name || '',
      resourceId: task.resource?.resourceId || '',
      status: task.status,
      scheduledAt: task.scheduledAt?.toISOString() || '',
      completedAt: task.completedAt?.toISOString() || '',
      worker: task.assignedWorker?.fullName || '',
      contractor: task.assignedContractor?.fullName || '',
      priorityScore: task.priorityScore,
    }))
  }

  if (type === 'daily-cleaning') {
    return {
      columns: [
        { label: 'Task', key: 'task' },
        { label: 'Resource', key: 'resource' },
        { label: 'Resource ID', key: 'resourceId' },
        { label: 'Status', key: 'status' },
        { label: 'Scheduled At', key: 'scheduledAt' },
        { label: 'Completed At', key: 'completedAt' },
        { label: 'Worker', key: 'worker' },
        { label: 'Contractor', key: 'contractor' },
        { label: 'Priority Score', key: 'priorityScore' },
      ],
      rows: await taskReport(startOfSelectedDay(date)),
    }
  }
  if (type === 'monthly-cleaning') {
    return {
      columns: [
        { label: 'Task', key: 'task' },
        { label: 'Resource', key: 'resource' },
        { label: 'Resource ID', key: 'resourceId' },
        { label: 'Status', key: 'status' },
        { label: 'Scheduled At', key: 'scheduledAt' },
        { label: 'Completed At', key: 'completedAt' },
        { label: 'Worker', key: 'worker' },
        { label: 'Contractor', key: 'contractor' },
        { label: 'Priority Score', key: 'priorityScore' },
      ],
      rows: await taskReport(monthRange(month)),
    }
  }
  if (type === 'worker-performance' || type === 'contractor-performance') {
    const performance = await getPerformance(resourceObjectIds, periodStart, now)
    const rows = type === 'worker-performance' ? performance.workers : performance.contractors
    return {
      columns: [
        { label: 'Name', key: 'name' },
        { label: 'Employee ID', key: 'employeeId' },
        { label: 'Tasks', key: 'taskCount' },
        { label: 'Completed Tasks', key: 'completedTasks' },
        { label: 'Completion Percent', key: 'completionPercent' },
        { label: 'Average Verified Hygiene Score', key: 'averageHygieneScore' },
        { label: 'Verified Ratings', key: 'verifiedRatings' },
      ],
      rows: rows.map((row) => ({
        name: row.name,
        employeeId: row.employeeId,
        taskCount: row.taskCount,
        completedTasks: row.completedTasks,
        completionPercent: row.completionPercent ?? 'Unavailable',
        averageHygieneScore: row.averageHygieneScore ?? 'Unavailable',
        verifiedRatings: row.verifiedRatings,
      })),
    }
  }
  if (type === 'complaint-reports') {
    const range = monthRange(month)
    const complaints = await Complaint.find({
      ...resourceFilter,
      createdAt: { $gte: range.start, $lt: range.end },
    })
      .populate('resource', 'name resourceId')
      .populate('assignedSupervisor', 'fullName')
      .sort({ createdAt: -1 })
      .lean()
    return {
      columns: [
        { label: 'Title', key: 'title' },
        { label: 'Category', key: 'category' },
        { label: 'Resource', key: 'resource' },
        { label: 'Resource ID', key: 'resourceId' },
        { label: 'Status', key: 'status' },
        { label: 'Assigned Supervisor', key: 'assignedSupervisor' },
        { label: 'Reported At', key: 'reportedAt' },
        { label: 'Resolved At', key: 'resolvedAt' },
        { label: 'Resolution Hours', key: 'resolutionHours' },
        { label: 'Cleanliness Rating', key: 'cleanlinessRating' },
      ],
      rows: complaints.map((complaint) => ({
        title: complaint.title,
        category: complaint.category,
        resource: complaint.resource?.name || '',
        resourceId: complaint.resource?.resourceId || '',
        status: complaint.status,
        assignedSupervisor: complaint.assignedSupervisor?.fullName || '',
        reportedAt: complaint.createdAt?.toISOString() || '',
        resolvedAt: complaint.resolvedAt?.toISOString() || '',
        resolutionHours: complaint.resolvedAt ? round((complaint.resolvedAt - complaint.createdAt) / 3600000, 2) : 'Unavailable',
        cleanlinessRating: complaint.cleanlinessRating ?? 'Unavailable',
      })),
    }
  }
  if (type === 'resource-hygiene') {
    const aggregates = await getResourceAggregates(resourceObjectIds, periodStart, now)
    const resources = aggregates.resources.filter((resource) => LEAF_RESOURCE_TYPES.has(resource.type))
    return {
      columns: [
        { label: 'Resource', key: 'resource' },
        { label: 'Resource ID', key: 'resourceId' },
        { label: 'Type', key: 'type' },
        { label: 'Scheduled Tasks', key: 'scheduledTasks' },
        { label: 'Completed Tasks', key: 'completedTasks' },
        { label: 'Pending Cleaning', key: 'pendingCleaning' },
        { label: 'Complaints (30 Days)', key: 'complaintCount' },
        { label: 'Average Verified Rating', key: 'averageVerifiedRating' },
        { label: 'Hygiene Score', key: 'hygieneScore' },
      ],
      rows: resources.map((resource) => {
        const row = resourceMetricsFor(resource, aggregates.taskMetrics, aggregates.recordMetrics, aggregates.complaintMetrics)
        return {
          resource: row.name,
          resourceId: row.resourceId,
          type: row.type,
          scheduledTasks: row.totalScheduled,
          completedTasks: row.completedCleaning,
          pendingCleaning: row.pendingCleaning,
          complaintCount: row.complaintCount,
          averageVerifiedRating: row.averageVerifiedRating ?? 'Unavailable',
          hygieneScore: row.hygieneScore ?? 'Unavailable',
        }
      }),
    }
  }
  throw new Error('Unsupported report type.')
}
