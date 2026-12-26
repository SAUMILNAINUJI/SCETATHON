import { Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { AuditLog } from '../models/AuditLog.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { paginateQuery } from '../utils/queryHelper.js';

const router = Router();

const userSchema = z.object({
  staffId: z.string().optional(),
  name: z.string().min(2),
  email: z.string().email(),
  role: z.enum(['Admin', 'Supervisor', 'Contractor', 'Worker', 'Campus']),
  block: z.string().default('Block A'),
  phone: z.string().optional(),
});

router.get('/', requireAuth, requireRole('Admin', 'Supervisor', 'Contractor'), async (req, res, next) => {
  try {
    if (req.user.role === 'Admin') {
      const result = await paginateQuery(User, req, ['name', 'email', 'staffId'], ['role', 'block'], ['name', '-name', 'createdAt', '-createdAt']);
      return res.json(result);
    }
    // Supervisor / Contractor get limited fields only for assignment
    const filter = { role: req.user.role === 'Supervisor' ? { $in: ['Contractor', 'Worker'] } : 'Worker' };
    if (req.user.block && req.user.block !== 'All') {
      filter.block = req.user.block;
    }
    const items = await User.find(filter).select('_id name role block').sort('name').lean();
    res.json({ items, pagination: { page: 1, limit: items.length, total: items.length, pages: 1 } });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireRole('Admin'), validateBody(userSchema), async (req, res, next) => {
  try {
    const tempPassword = crypto.randomBytes(6).toString('hex');
    const passwordHash = await bcrypt.hash(tempPassword, 10);
    const created = await User.create({ ...req.body, passwordHash, mustChangePassword: true });
    await AuditLog.create({ actor: req.user.name, role: req.user.role, action: 'Created user', target: created.email });
    const safeUser = await User.findById(created._id).lean();
    res.status(201).json({ user: safeUser, tempPassword });
  } catch (err) {
    next(err);
  }
});

router.post('/import', requireAuth, requireRole('Admin'), async (req, res, next) => {
  try {
    const records = Array.isArray(req.body) ? req.body : req.body.records;
    if (!Array.isArray(records)) {
      return res.status(400).json({ error: 'Body must be a JSON array of staff records' });
    }
    const validRoles = ['Admin', 'Supervisor', 'Contractor', 'Worker', 'Campus'];
    let added = 0;
    let updated = 0;
    const failed = [];

    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      const reasons = [];
      if (!r.staffId || String(r.staffId).trim() === '') reasons.push('Missing staffId');
      if (!r.name || String(r.name).trim() === '') reasons.push('Missing name');
      if (!r.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)) reasons.push('Invalid email');
      if (!validRoles.includes(r.role)) reasons.push(`Invalid role (${r.role || 'empty'})`);

      if (reasons.length > 0) {
        failed.push({ row: i + 1, staffId: r.staffId || '—', name: r.name || '—', reasons: reasons.join(', ') });
        continue;
      }

      const existing = await User.findOne({ staffId: r.staffId });
      if (existing) {
        existing.name = r.name;
        existing.email = r.email.toLowerCase();
        existing.role = r.role;
        existing.block = r.block || existing.block;
        await existing.save();
        updated += 1;
      } else {
        const tempPassword = crypto.randomBytes(6).toString('hex');
        const passwordHash = await bcrypt.hash(tempPassword, 10);
        await User.create({
          staffId: r.staffId,
          name: r.name,
          email: r.email.toLowerCase(),
          role: r.role,
          block: r.block || 'Block A',
          passwordHash,
          mustChangePassword: true,
        });
        added += 1;
      }
    }

    await AuditLog.create({
      actor: req.user.name,
      role: req.user.role,
      action: `Imported users: ${added} added, ${updated} updated, ${failed.length} failed`,
      target: 'Users',
    });

    res.json({ added, updated, failed });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireRole('Admin'), async (req, res, next) => {
  try {
    const removed = await User.findByIdAndDelete(req.params.id);
    if (!removed) return res.status(404).json({ error: 'User not found' });
    await AuditLog.create({ actor: req.user.name, role: req.user.role, action: 'Deleted user', target: removed.email });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
