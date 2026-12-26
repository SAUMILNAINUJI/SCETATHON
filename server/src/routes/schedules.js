import { Router } from 'express';
import { z } from 'zod';
import { Schedule } from '../models/Schedule.js';
import { Resource } from '../models/Resource.js';
import { Task } from '../models/Task.js';
import { User } from '../models/User.js';
import { AuditLog } from '../models/AuditLog.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { paginateQuery } from '../utils/queryHelper.js';

const router = Router();

const scheduleSchema = z.object({
  resourceId: z.string().min(1),
  frequency: z.enum(['Twice Daily', 'Every 4 Hours', 'Daily', 'Weekly']),
  checklist: z.array(z.string()).default([]),
});

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const result = await paginateQuery(Schedule, req, [], ['frequency']);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireRole('Admin'), validateBody(scheduleSchema), async (req, res, next) => {
  try {
    const updated = await Schedule.findOneAndUpdate(
      { resourceId: req.body.resourceId },
      req.body,
      { upsert: true, new: true }
    );
    await AuditLog.create({ actor: req.user.name, role: req.user.role, action: 'Saved schedule', target: String(req.body.resourceId) });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.post('/generate', requireAuth, requireRole('Admin'), async (req, res, next) => {
  try {
    const schedules = await Schedule.find({ active: true }).lean();
    const workers = await User.find({ role: 'Worker' }).lean();
    let created = 0;

    for (let i = 0; i < schedules.length; i++) {
      const sch = schedules[i];
      const resource = await Resource.findById(sch.resourceId).lean();
      if (!resource) continue;
      const worker = workers[i % Math.max(1, workers.length)];
      await Task.create({
        title: `${resource.name} (${sch.frequency})`,
        resourceId: resource._id,
        block: resource.block,
        assignedTo: worker ? String(worker._id) : '',
        status: 'pending',
        priority: 'normal',
      });
      created += 1;
    }

    await AuditLog.create({ actor: req.user.name, role: req.user.role, action: `Generated ${created} scheduled tasks`, target: 'All Blocks' });
    res.json({ created });
  } catch (err) {
    next(err);
  }
});

export default router;
