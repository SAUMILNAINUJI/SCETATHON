import { Router } from 'express';
import { z } from 'zod';
import { Resource } from '../models/Resource.js';
import { AuditLog } from '../models/AuditLog.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { paginateQuery } from '../utils/queryHelper.js';

const router = Router();

const resourceSchema = z.object({
  code: z.string().min(2).optional(),
  block: z.string().min(1),
  floor: z.string().min(1),
  name: z.string().min(2),
  type: z.string().min(2),
});

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const result = await paginateQuery(Resource, req, ['name', 'code', 'block'], ['block', 'type']);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireRole('Admin'), validateBody(resourceSchema), async (req, res, next) => {
  try {
    const code = req.body.code || `Z-${Date.now().toString().slice(-4)}`;
    const created = await Resource.create({ ...req.body, code, qrCode: `ISWACHH-${code}` });
    await AuditLog.create({ actor: req.user.name, role: req.user.role, action: 'Created resource', target: created.name });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAuth, requireRole('Admin'), validateBody(resourceSchema.partial()), async (req, res, next) => {
  try {
    const updated = await Resource.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!updated) return res.status(404).json({ error: 'Resource not found' });
    await AuditLog.create({ actor: req.user.name, role: req.user.role, action: 'Updated resource', target: updated.name });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireRole('Admin'), async (req, res, next) => {
  try {
    const removed = await Resource.findByIdAndDelete(req.params.id);
    if (!removed) return res.status(404).json({ error: 'Resource not found' });
    await AuditLog.create({ actor: req.user.name, role: req.user.role, action: 'Deleted resource', target: removed.name });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
