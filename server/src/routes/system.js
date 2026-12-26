import { Router } from 'express';
import { Notification } from '../models/Notification.js';
import { AuditLog } from '../models/AuditLog.js';
import { Setting } from '../models/Setting.js';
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

router.get('/audit', requireAuth, async (req, res, next) => {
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

export default router;
