import { Router } from 'express';
import { z } from 'zod';
import { Task } from '../models/Task.js';
import { AuditLog } from '../models/AuditLog.js';
import { Notification } from '../models/Notification.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { uploadPhoto } from '../middleware/upload.js';
import { uploadImageBuffer } from '../config/cloudinary.js';
import { paginateQuery } from '../utils/queryHelper.js';

const router = Router();

router.get('/', requireAuth, async (req, res, next) => {
  try {
    if (req.user.role === 'Worker') {
      req.query.assignedTo = String(req.user.id);
    } else if ((req.user.role === 'Supervisor' || req.user.role === 'Contractor') && req.user.block && req.user.block !== 'All') {
      req.query.block = req.user.block;
    }
    const result = await paginateQuery(Task, req, ['title', 'block'], ['block', 'status', 'priority', 'assignedTo']);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/allocate', requireAuth, requireRole('Admin', 'Supervisor'), validateBody(z.object({ contractorId: z.string().min(1) })), async (req, res, next) => {
  try {
    const task = await Task.findByIdAndUpdate(req.params.id, { contractorId: req.body.contractorId, status: 'pending' }, { new: true });
    if (!task) return res.status(404).json({ error: 'Task not found' });
    await AuditLog.create({ actor: req.user.name, role: req.user.role, action: 'Allocated task to contractor', target: task.title });
    res.json(task);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/assign', requireAuth, requireRole('Admin', 'Contractor'), validateBody(z.object({ workerId: z.string().min(1) })), async (req, res, next) => {
  try {
    const task = await Task.findByIdAndUpdate(req.params.id, { assignedTo: req.body.workerId }, { new: true });
    if (!task) return res.status(404).json({ error: 'Task not found' });
    await AuditLog.create({ actor: req.user.name, role: req.user.role, action: 'Assigned task to worker', target: task.title });
    res.json(task);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:id/submit',
  requireAuth,
  uploadPhoto.fields([{ name: 'beforePhoto', maxCount: 1 }, { name: 'afterPhoto', maxCount: 1 }]),
  async (req, res, next) => {
    try {
      const task = await Task.findById(req.params.id);
      if (!task) return res.status(404).json({ error: 'Task not found' });

      if (req.files?.beforePhoto?.[0]) {
        task.beforePhotoUrl = await uploadImageBuffer(req.files.beforePhoto[0].buffer, 'iswachh/tasks');
      }
      if (req.files?.afterPhoto?.[0]) {
        task.afterPhotoUrl = await uploadImageBuffer(req.files.afterPhoto[0].buffer, 'iswachh/tasks');
      }
      if (req.body.checklistDone) {
        task.checklistDone = Array.isArray(req.body.checklistDone) ? req.body.checklistDone : JSON.parse(req.body.checklistDone);
      }
      task.status = 'completed';
      await task.save();

      await AuditLog.create({ actor: req.user.name, role: req.user.role, action: 'Submitted completed task', target: task.title });
      res.json(task);
    } catch (err) {
      next(err);
    }
  }
);

router.patch('/:id/review', requireAuth, requireRole('Admin', 'Supervisor', 'Contractor'), validateBody(z.object({ approved: z.boolean(), reason: z.string().optional() })), async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ error: 'Task not found' });

    if (req.body.approved) {
      task.status = 'verified';
      task.rejectionReason = '';
    } else {
      task.rejectionCount += 1;
      task.status = 'rejected';
      task.rejectionReason = req.body.reason || 'Needs re-cleaning';
      if (task.rejectionCount >= 2) {
        task.escalatedToAdmin = true;
        await Notification.create({
          targetRole: 'Admin',
          title: 'Task Escalated (2nd Rejection)',
          message: `${task.title} in ${task.block} failed verification twice.`,
        });
      }
    }
    await task.save();
    await AuditLog.create({
      actor: req.user.name,
      role: req.user.role,
      action: req.body.approved ? 'Verified task' : `Rejected task: ${task.rejectionReason}`,
      target: task.title,
    });
    res.json(task);
  } catch (err) {
    next(err);
  }
});

export default router;
