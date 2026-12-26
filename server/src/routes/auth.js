import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { User } from '../models/User.js';
import { OtpToken } from '../models/OtpToken.js';
import { validateBody } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { error: 'Too many attempts, please try again later.' },
});

function signUser(user) {
  return jwt.sign(
    { id: String(user._id), email: user.email, name: user.name, role: user.role, block: user.block },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  secure: process.env.NODE_ENV === 'production',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

async function createOtp(phone, purpose) {
  const code = String(crypto.randomInt(100000, 999999));
  const codeHash = await bcrypt.hash(code, 8);
  await OtpToken.deleteMany({ phone, purpose });
  await OtpToken.create({
    phone,
    purpose,
    codeHash,
    attempts: 0,
    expiresAt: new Date(Date.now() + 5 * 60 * 1000),
  });
  return code;
}

async function verifyOtpCode(phone, purpose, code) {
  const token = await OtpToken.findOne({ phone, purpose });
  if (!token) return { ok: false, error: 'OTP expired or not found. Request a new one.' };
  if (token.expiresAt.getTime() < Date.now()) {
    await token.deleteOne();
    return { ok: false, error: 'OTP expired. Request a new one.' };
  }
  if (token.attempts >= 5) {
    return { ok: false, error: 'Maximum 5 OTP attempts exceeded. Request a new OTP.' };
  }
  const match = await bcrypt.compare(String(code), token.codeHash);
  if (!match) {
    token.attempts += 1;
    await token.save();
    return { ok: false, error: `Invalid OTP (${5 - token.attempts} attempts left).` };
  }
  await token.deleteOne();
  return { ok: true };
}

const signupSchema = z.object({
  campusSubRole: z.enum(['Student', 'Faculty', 'Staff']),
  name: z.string().min(2),
  staffId: z.string().min(2),
  phone: z.string().regex(/^\d{10}$/, 'Enter a valid 10-digit mobile number'),
  email: z.string().email().optional().or(z.literal('')),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

router.post('/signup', loginLimiter, validateBody(signupSchema), async (req, res, next) => {
  try {
    const { campusSubRole, name, staffId, phone, email, password } = req.body;
    const existing = await User.findOne({
      $or: [
        { phone },
        { staffId },
        ...(email ? [{ email: email.toLowerCase() }] : []),
      ],
    });
    if (existing) {
      return res.status(409).json({ error: 'Mobile number, ID, or email is already registered.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await User.create({
      role: 'Campus',
      campusSubRole,
      name,
      staffId,
      phone,
      ...(email ? { email: email.toLowerCase() } : {}),
      passwordHash,
      isVerified: false,
    });

    const otp = await createOtp(phone, 'signup');
    res.status(201).json({
      ok: true,
      phone,
      ...(process.env.ENABLE_DEMO_LOGIN === 'true' ? { demoOtp: otp } : {}),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/verify-otp', loginLimiter, validateBody(z.object({ phone: z.string().regex(/^\d{10}$/), code: z.string().length(6) })), async (req, res, next) => {
  try {
    const check = await verifyOtpCode(req.body.phone, 'signup', req.body.code);
    if (!check.ok) return res.status(400).json({ error: check.error });

    const user = await User.findOneAndUpdate({ phone: req.body.phone }, { isVerified: true }, { new: true });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const token = signUser(user);
    res.cookie('iswachh_token', token, COOKIE_OPTIONS);
    res.json({ user: { id: String(user._id), name: user.name, email: user.email, phone: user.phone, role: user.role, block: user.block } });
  } catch (err) {
    next(err);
  }
});

router.post('/resend-otp', loginLimiter, validateBody(z.object({ phone: z.string().regex(/^\d{10}$/), purpose: z.enum(['signup', 'reset']).default('signup') })), async (req, res, next) => {
  try {
    const otp = await createOtp(req.body.phone, req.body.purpose);
    res.json({ ok: true, ...(process.env.ENABLE_DEMO_LOGIN === 'true' ? { demoOtp: otp } : {}) });
  } catch (err) {
    next(err);
  }
});

const loginSchema = z.object({
  email: z.string().min(3), // accepts mobile number or email
  password: z.string().min(4),
});

router.post('/login', loginLimiter, validateBody(loginSchema), async (req, res, next) => {
  try {
    const identifier = req.body.email.trim();
    const query = /^\d{10}$/.test(identifier) ? { phone: identifier } : { email: identifier.toLowerCase() };
    const user = await User.findOne(query).select('+passwordHash');
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });
    if (user.isVerified === false) return res.status(403).json({ error: 'Account not verified. Please verify OTP.' });

    const ok = await bcrypt.compare(req.body.password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

    const token = signUser(user);
    res.cookie('iswachh_token', token, COOKIE_OPTIONS);
    res.json({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        block: user.block,
        mustChangePassword: Boolean(user.mustChangePassword),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/forgot-password', loginLimiter, validateBody(z.object({ phone: z.string().regex(/^\d{10}$/) })), async (req, res, next) => {
  try {
    const user = await User.findOne({ phone: req.body.phone });
    if (!user) return res.status(404).json({ error: 'No account found with that mobile number' });
    const otp = await createOtp(req.body.phone, 'reset');
    res.json({ ok: true, ...(process.env.ENABLE_DEMO_LOGIN === 'true' ? { demoOtp: otp } : {}) });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', loginLimiter, validateBody(z.object({ phone: z.string().regex(/^\d{10}$/), code: z.string().length(6), newPassword: z.string().min(8) })), async (req, res, next) => {
  try {
    const check = await verifyOtpCode(req.body.phone, 'reset', req.body.code);
    if (!check.ok) return res.status(400).json({ error: check.error });
    const passwordHash = await bcrypt.hash(req.body.newPassword, 10);
    await User.findOneAndUpdate({ phone: req.body.phone }, { passwordHash, mustChangePassword: false });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/demo', loginLimiter, validateBody(z.object({ role: z.enum(['Admin', 'Supervisor', 'Contractor', 'Worker', 'Campus']) })), async (req, res, next) => {
  try {
    if (process.env.ENABLE_DEMO_LOGIN !== 'true') {
      return res.status(403).json({ error: 'Demo login is disabled' });
    }
    const user = await User.findOne({ role: req.body.role });
    if (!user) return res.status(404).json({ error: 'Demo user not found' });
    const token = signUser(user);
    res.cookie('iswachh_token', token, COOKIE_OPTIONS);
    res.json({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        block: user.block,
        mustChangePassword: false,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/change-password', requireAuth, validateBody(z.object({ newPassword: z.string().min(8) })), async (req, res, next) => {
  try {
    const passwordHash = await bcrypt.hash(req.body.newPassword, 10);
    await User.findByIdAndUpdate(req.user.id, { passwordHash, mustChangePassword: false });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res) => {
  res.clearCookie('iswachh_token', COOKIE_OPTIONS);
  res.json({ ok: true });
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).lean();
    if (!user) return res.status(401).json({ error: 'Session expired' });
    res.json({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        block: user.block,
        mustChangePassword: Boolean(user.mustChangePassword),
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
