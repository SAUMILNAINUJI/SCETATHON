import { Router } from 'express';
import { z } from 'zod';
import { Rating } from '../models/Rating.js';
import { AuditLog } from '../models/AuditLog.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { paginateQuery } from '../utils/queryHelper.js';

const router = Router();

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const result = await paginateQuery(Rating, req, ['block', 'comment'], ['block', 'rating']);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, validateBody(z.object({ resourceId: z.string().min(1), block: z.string().min(1), rating: z.enum(['happy', 'neutral', 'sad']), comment: z.string().optional() })), async (req, res, next) => {
  try {
    const created = await Rating.create(req.body);
    await AuditLog.create({ actor: req.user.name, role: req.user.role, action: `Submitted ${req.body.rating} rating`, target: req.body.block });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

export default router;
