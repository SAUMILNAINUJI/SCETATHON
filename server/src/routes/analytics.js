import { Router } from 'express';
import { Task } from '../models/Task.js';
import { Complaint } from '../models/Complaint.js';
import { Rating } from '../models/Rating.js';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

async function computeBlockStats(blockName) {
  const [tasks, ratings, openComplaints] = await Promise.all([
    Task.find({ block: blockName }).lean(),
    Rating.find({ block: blockName }).lean(),
    Complaint.countDocuments({ block: blockName, status: 'open' }),
  ]);

  const completed = tasks.filter((t) => t.status === 'completed' || t.status === 'verified').length;
  const onTimePct = tasks.length ? Math.round((completed / tasks.length) * 100) : 100;
  const ratingScore = ratings.length
    ? Math.round(ratings.reduce((s, r) => s + (r.rating === 'happy' ? 100 : r.rating === 'neutral' ? 65 : 20), 0) / ratings.length)
    : 80;
  const complaintScore = Math.max(0, 100 - 20 * openComplaints);
  const score = Math.round(0.4 * onTimePct + 0.3 * ratingScore + 0.3 * complaintScore);
  const status = score >= 80 ? 'green' : score >= 50 ? 'yellow' : 'red';
  return { block: blockName, score, status, onTimePct, ratingScore, complaintScore, openComplaints, totalTasks: tasks.length, completedTasks: completed };
}

router.get('/dashboard', requireAuth, async (req, res, next) => {
  try {
    const [completedTasks, overdueTasks, openComplaints, ratings] = await Promise.all([
      Task.countDocuments({ status: { $in: ['completed', 'verified'] } }),
      Task.countDocuments({ status: 'pending', priority: 'high' }),
      Complaint.countDocuments({ status: 'open' }),
      Rating.find().lean(),
    ]);
    const avgRating = ratings.length
      ? Number((ratings.reduce((s, r) => s + (r.rating === 'happy' ? 5 : r.rating === 'neutral' ? 3 : 1), 0) / ratings.length).toFixed(1))
      : 0;
    res.json({ completedTasks, overdueTasks, openComplaints, avgRating });
  } catch (err) {
    next(err);
  }
});

router.get('/heatmap', requireAuth, async (req, res, next) => {
  try {
    const blocks = await Promise.all(['Block A', 'Block B', 'Block C'].map(computeBlockStats));
    res.json({ blocks });
  } catch (err) {
    next(err);
  }
});

router.get('/reports', requireAuth, async (req, res, next) => {
  try {
    const blocks = await Promise.all(['Block A', 'Block B', 'Block C'].map(computeBlockStats));
    const tasksByDate = await Task.aggregate([
      { $group: { _id: '$scheduledDate', completed: { $sum: { $cond: [{ $in: ['$status', ['completed', 'verified']] }, 1, 0] } }, total: { $sum: 1 } } },
      { $sort: { _id: 1 } },
      { $limit: 7 },
    ]);
    const contractors = await User.find({ role: 'Contractor' }).select('_id name block').lean();
    const contractorScores = await Promise.all(
      contractors.map(async (c) => {
        const stats = await computeBlockStats(c.block);
        const tasks = await Task.find({ block: c.block }).lean();
        const verified = tasks.filter((t) => t.status === 'verified');
        const firstTime = verified.length ? Math.round((verified.filter((t) => (t.rejectionCount || 0) === 0).length / verified.length) * 100) : 100;
        const performance = Math.round(0.5 * stats.onTimePct + 0.3 * firstTime + 0.2 * stats.ratingScore);
        return { ...c, onTime: stats.onTimePct, firstTimeApproval: firstTime, rating: stats.ratingScore, performance };
      })
    );
    res.json({ blocks, weekly: tasksByDate, contractorScores });
  } catch (err) {
    next(err);
  }
});

export default router;
