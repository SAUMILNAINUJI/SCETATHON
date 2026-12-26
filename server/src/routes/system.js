import { Router } from 'express';
import { Notification } from '../models/Notification.js';
import { AuditLog } from '../models/AuditLog.js';
import { Setting } from '../models/Setting.js';
import { Complaint } from '../models/Complaint.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { paginateQuery } from '../utils/queryHelper.js';

const router = Router();

router.get('/notifications', requireAuth, async (req, res, next) => {
  try {
    const items = await Notification.find({ $or: [{ targetRole: 'All' }, { targetRole: req.user.role }] })
      .sort('-createdAt')
      .limit(20)
      .lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.get('/audit', requireAuth, requireRole('Admin'), async (req, res, next) => {
  try {
    const result = await paginateQuery(AuditLog, req, ['actor', 'role', 'action', 'target'], ['role']);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/settings', requireAuth, async (req, res, next) => {
  try {
    let settings = await Setting.findOne({ key: 'default' }).lean();
    if (!settings) settings = await Setting.create({ key: 'default' });
    res.json(settings);
  } catch (err) {
    next(err);
  }
});

router.put('/settings', requireAuth, requireRole('Admin'), async (req, res, next) => {
  try {
    const updated = await Setting.findOneAndUpdate({ key: 'default' }, req.body, { upsert: true, new: true });
    await AuditLog.create({ actor: req.user.name, role: req.user.role, action: 'Updated system settings', target: 'Settings' });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.post('/settings/simulate-time', requireAuth, requireRole('Admin'), async (req, res, next) => {
  try {
    const openList = await Complaint.find({ status: { $in: ['open', 'assigned'] } });
    let reminded = 0;
    let escalated = 0;
    for (const c of openList) {
      if (c.supervisorReminded && !c.escalatedToAdmin) {
        c.escalatedToAdmin = true;
        await c.save();
        escalated += 1;
      } else if (!c.supervisorReminded) {
        c.supervisorReminded = true;
        await c.save();
        reminded += 1;
      }
    }
    if (reminded > 0) {
      await Notification.create({ targetRole: 'Supervisor', title: 'SLA Reminder', message: `${reminded} complaint(s) nearing SLA.` });
    }
    if (escalated > 0) {
      await Notification.create({ targetRole: 'Admin', title: 'SLA Escalation', message: `${escalated} complaint(s) escalated to Admin.` });
    }
    await AuditLog.create({ actor: req.user.name, role: req.user.role, action: `Simulated +60m: ${reminded} reminded, ${escalated} escalated`, target: 'Escalation' });
    res.json({ reminded, escalated });
  } catch (err) {
    next(err);
  }
});

export default router;
