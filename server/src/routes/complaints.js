import { Router } from 'express';
import { z } from 'zod';
import { Complaint } from '../models/Complaint.js';
import { AuditLog } from '../models/AuditLog.js';
import { Notification } from '../models/Notification.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { uploadPhoto } from '../middleware/upload.js';
import { uploadImageBuffer } from '../config/cloudinary.js';
import { paginateQuery } from '../utils/queryHelper.js';

const router = Router();

const ALLOWED_STATUS_BY_ROLE = {
  Admin: ['open', 'assigned', 'in_progress', 'resolved', 'verified', 'closed'],
  Supervisor: ['open', 'assigned', 'verified'],
  Contractor: ['assigned', 'in_progress'],
  Worker: ['in_progress', 'resolved'],
  Campus: ['closed', 'open'],
};

router.get('/', requireAuth, async (req, res, next) => {
  try {
    if (req.user.role === 'Campus') {
      req.query.reportedById = String(req.user.id);
    } else if (req.user.role === 'Worker') {
      req.query.assignedTo = String(req.user.id);
    } else if ((req.user.role === 'Supervisor' || req.user.role === 'Contractor') && req.user.block && req.user.block !== 'All') {
      req.query.block = req.user.block;
    }
    const result = await paginateQuery(
      Complaint,
      req,
      ['title', 'block', 'category'],
      ['block', 'status', 'priority', 'reportedById', 'assignedTo'],
      ['createdAt', '-createdAt', 'priority', '-priority', 'status', '-status']
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, uploadPhoto.single('photo'), async (req, res, next) => {
  try {
    const { title, resourceId, block, category, description, clientId } = req.body;
    if (clientId) {
      const existingByClient = await Complaint.findOne({ clientId });
      if (existingByClient) return res.status(200).json(existingByClient);
    }
    if (!resourceId || !block || !category) {
      return res.status(400).json({ error: 'resourceId, block, and category are required' });
    }

    const duplicate = await Complaint.findOne({
      resourceId,
      category,
      status: { $in: ['open', 'assigned', 'in_progress'] },
    });
    if (duplicate) {
      return res.status(409).json({ error: 'Duplicate open complaint exists', duplicate });
    }

    let beforePhotoUrl = '';
    if (req.file) {
      beforePhotoUrl = await uploadImageBuffer(req.file.buffer, 'iswachh/complaints');
    }

    const created = await Complaint.create({
      title: title || `${category} issue`,
      resourceId,
      block,
      category,
      description: description || '',
      beforePhotoUrl,
      priority: category === 'Hazardous' || category === 'Waterlogging' ? 'high' : 'normal',
      reportedBy: req.user.name,
      reportedById: req.user.id,
      clientId: clientId || undefined,
    });

    await AuditLog.create({ actor: req.user.name, role: req.user.role, action: 'Reported complaint', target: created.title });
    await Notification.create({
      targetRole: 'Supervisor',
      title: 'New Campus Complaint',
      message: `${created.title} reported in ${created.block}.`,
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/upvote', requireAuth, async (req, res, next) => {
  try {
    const updated = await Complaint.findByIdAndUpdate(req.params.id, { $inc: { upvotes: 1 } }, { new: true });
    if (!updated) return res.status(404).json({ error: 'Complaint not found' });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:id/status',
  requireAuth,
  validateBody(
    z.object({
      status: z.enum(['open', 'assigned', 'in_progress', 'resolved', 'verified', 'closed']),
      reason: z.string().optional(),
      assignedTo: z.string().optional(),
      afterPhotoUrl: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const c = await Complaint.findById(req.params.id);
      if (!c) return res.status(404).json({ error: 'Complaint not found' });

      const allowed = ALLOWED_STATUS_BY_ROLE[req.user.role] || [];
      if (!allowed.includes(req.body.status)) {
        return res.status(403).json({ error: `Role ${req.user.role} cannot set status to ${req.body.status}` });
      }

      if (req.user.role === 'Campus' && String(c.reportedById) !== String(req.user.id)) {
        return res.status(403).json({ error: 'Forbidden: you can only update your own complaints' });
      }
      if (req.user.role === 'Worker' && String(c.assignedTo) !== String(req.user.id)) {
        return res.status(403).json({ error: 'Forbidden: complaint is not assigned to you' });
      }
      if ((req.user.role === 'Supervisor' || req.user.role === 'Contractor') && req.user.block && req.user.block !== 'All' && !req.user.block.includes(c.block)) {
        return res.status(403).json({ error: 'Forbidden: complaint is outside your assigned block' });
      }

      if (req.body.status === 'resolved' && !req.body.afterPhotoUrl && !c.afterPhotoUrl) {
        return res.status(400).json({ error: 'An after photo is required to resolve a complaint.' });
      }

      c.status = req.body.status;
      if (req.body.assignedTo) c.assignedTo = req.body.assignedTo;
      if (req.body.afterPhotoUrl) c.afterPhotoUrl = req.body.afterPhotoUrl;

      if (req.body.status === 'open' && req.body.reason) {
        c.rejectionCount += 1;
        c.reopenReason = req.body.reason;
        if (c.rejectionCount >= 2) {
          c.escalatedToAdmin = true;
          await Notification.create({
            targetRole: 'Admin',
            title: 'Complaint Escalated (Reopened Twice)',
            message: `${c.title} in ${c.block} was reopened twice.`,
          });
        }
      }
      await c.save();
      await AuditLog.create({ actor: req.user.name, role: req.user.role, action: `Updated complaint to ${c.status}`, target: c.title });
      res.json(c);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
