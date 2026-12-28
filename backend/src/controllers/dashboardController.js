import AdminActivity from '../models/AdminActivity.js'
import CampusResource from '../models/CampusResource.js'
import CleaningRecord from '../models/CleaningRecord.js'
import CleaningTask from '../models/CleaningTask.js'
import Complaint from '../models/Complaint.js'
import User from '../models/User.js'

function startOfDay(date) {
  const start = new Date(date)
  start.setHours(0, 0, 0, 0)
  return start
}

export async function adminDashboard(req, res, next) {
  try {
    const now = new Date()
    const todayStart = startOfDay(now)
    const tomorrowStart = new Date(todayStart)
    tomorrowStart.setDate(tomorrowStart.getDate() + 1)
    const weekStart = new Date(todayStart)
    weekStart.setDate(weekStart.getDate() - 6)

    const activeTaskFilter = { status: { $in: ['scheduled', 'pending'] } }
    const [
      totalResources,
      registeredWorkers,
      activeContractors,
      todayScheduledTasks,
      completedTasks,
      pendingTasks,
      overdueTasks,
      openComplaints,
      hygieneSummary,
      dailyCleaning,
      dailyTasks,
      recentActivities,
    ] = await Promise.all([
      CampusResource.countDocuments(),
      User.countDocuments({ role: 'worker', status: { $ne: 'rejected' } }),
      User.countDocuments({ role: 'contractor', status: 'active' }),
      CleaningTask.countDocuments({ scheduledAt: { $gte: todayStart, $lt: tomorrowStart } }),
      CleaningTask.countDocuments({ status: 'completed' }),
      CleaningTask.countDocuments({ ...activeTaskFilter, scheduledAt: { $gte: now } }),
      CleaningTask.countDocuments({ ...activeTaskFilter, scheduledAt: { $lt: now } }),
      Complaint.countDocuments({ status: { $in: ['open', 'assigned', 'in-progress'] }, linkedComplaint: null }),
      CleaningRecord.aggregate([
        { $match: { hygieneScore: { $type: 'number' } } },
        { $group: { _id: null, average: { $avg: '$hygieneScore' } } },
      ]),
      CleaningRecord.aggregate([
        { $match: { completedAt: { $gte: weekStart, $lt: tomorrowStart }, hygieneScore: { $type: 'number' } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$completedAt' } }, averageScore: { $avg: '$hygieneScore' } } },
      ]),
      CleaningTask.aggregate([
        { $match: { status: 'completed', completedAt: { $gte: weekStart, $lt: tomorrowStart } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$completedAt' } }, completedTasks: { $sum: 1 } } },
      ]),
      AdminActivity.find()
        .populate('actor', 'fullName role')
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
    ])

    const scoreByDay = new Map(dailyCleaning.map((item) => [item._id, item.averageScore]))
    const completedByDay = new Map(dailyTasks.map((item) => [item._id, item.completedTasks]))
    const cleaningPerformance = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(weekStart)
      date.setDate(weekStart.getDate() + index)
      const key = date.toISOString().slice(0, 10)
      return {
        date: key,
        day: new Intl.DateTimeFormat('en', { weekday: 'short' }).format(date),
        averageScore: scoreByDay.has(key) ? Math.round(scoreByDay.get(key) * 10) / 10 : null,
        completedTasks: completedByDay.get(key) ?? 0,
      }
    })

    return res.json({
      status: 'ok',
      metrics: {
        totalResources,
        registeredWorkers,
        activeContractors,
        todayScheduledTasks,
        completedTasks,
        pendingTasks,
        overdueTasks,
        openComplaints,
        averageHygieneScore: hygieneSummary[0]?.average == null
          ? null
          : Math.round(hygieneSummary[0].average * 10) / 10,
      },
      cleaningPerformance,
      recentActivities,
    })
  } catch (error) {
    return next(error)
  }
}
