import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { User } from '../models/User.js';
import { validateBody } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { error: 'Too many login attempts, please try again later.' },
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

function signUser(user) {
  return jwt.sign(
    { id: user._id, email: user.email, name: user.name, role: user.role, block: user.block },
    process.env.JWT_SECRET || 'dev_secret',
    { expiresIn: '7d' }
  );
}

const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  secure: process.env.NODE_ENV === 'production',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

router.post('/login', loginLimiter, validateBody(loginSchema), async (req, res, next) => {
  try {
    const user = await User.findOne({ email: req.body.email.toLowerCase() });
    if (!user) return res.status(401).json({ error: 'Invalid email or password' });
    const ok = await bcrypt.compare(req.body.password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Invalid email or password' });
    const token = signUser(user);
    res.cookie('iswachh_token', token, COOKIE_OPTIONS);
    res.json({ user: { id: user._id, name: user.name, email: user.email, role: user.role, block: user.block } });
  } catch (err) {
    next(err);
  }
});

router.post('/demo', loginLimiter, validateBody(z.object({ role: z.enum(['Admin', 'Supervisor', 'Contractor', 'Worker', 'Campus']) })), async (req, res, next) => {
  try {
    if (process.env.ENABLE_DEMO_LOGIN === 'false') {
      return res.status(403).json({ error: 'Demo login is disabled' });
    }
    const user = await User.findOne({ role: req.body.role });
    if (!user) return res.status(404).json({ error: 'Demo user not found' });
    const token = signUser(user);
    res.cookie('iswachh_token', token, COOKIE_OPTIONS);
    res.json({ user: { id: user._id, name: user.name, email: user.email, role: user.role, block: user.block } });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res) => {
  res.clearCookie('iswachh_token', COOKIE_OPTIONS);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;
