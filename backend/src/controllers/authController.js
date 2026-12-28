import crypto from 'node:crypto'
import bcrypt from 'bcrypt'
import User, { APPROVAL_ROLES, SUPPORTED_LANGUAGES, USER_ROLES } from '../models/User.js'
import {
  clearSessionCookie,
  hashResetToken,
  publicUser,
  setSessionCookie,
} from '../utils/auth.js'

const BCRYPT_ROUNDS = 12
const PASSWORD_MIN_LENGTH = 10
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const mobilePattern = /^[0-9]{10}$/
const OTP_EXPIRY_MS = 5 * 60 * 1000
const OTP_MAX_ATTEMPTS = 5

function normalizedEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

function isValidPassword(value) {
  return typeof value === 'string'
    && value.length >= PASSWORD_MIN_LENGTH
    && Buffer.byteLength(value, 'utf8') <= 72
}

function accountAvailabilityMessage(status) {
  if (status === 'pending') return 'Your account is awaiting administrator approval.'
  if (status === 'rejected') return 'Your account request was not approved. Contact the campus administrator.'
  if (status === 'suspended') return 'Your account is suspended. Contact the campus administrator.'
  return 'Email or password is incorrect.'
}

export async function register(req, res, next) {
  try {
    const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : ''
    const email = normalizedEmail(req.body.email)
    const mobile = typeof req.body.mobile === 'string' ? req.body.mobile.trim() : ''
    const { password } = req.body
    const requestedRole = req.body.role ?? 'student'

    if (fullName.length < 2 || fullName.length > 100) {
      return res.status(400).json({ status: 'error', message: 'Enter a name between 2 and 100 characters.' })
    }
    if (!emailPattern.test(email) || email.length > 254) {
      return res.status(400).json({ status: 'error', message: 'Enter a valid email address.' })
    }
    if (mobile && !mobilePattern.test(mobile)) {
      return res.status(400).json({ status: 'error', message: 'Enter a valid 10-digit mobile number.' })
    }
    if (!isValidPassword(password)) {
      return res.status(400).json({ status: 'error', message: 'Password must be 10–72 characters long.' })
    }
    if (!USER_ROLES.includes(requestedRole) || requestedRole === 'admin') {
      return res.status(400).json({ status: 'error', message: 'Choose a role available for self-registration.' })
    }

    const existing = await User.exists(mobile ? { $or: [{ email }, { mobile }] } : { email })
    if (existing) {
      return res.status(409).json({ status: 'error', message: 'An account with this email or mobile number already exists.' })
    }

    const status = APPROVAL_ROLES.includes(requestedRole) ? 'pending' : 'active'
    const userData = {
      fullName,
      email,
      passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS),
      role: requestedRole,
      status,
    }
    if (mobile) userData.mobile = mobile
    const user = await User.create(userData)

    if (mobile) {
      return res.status(202).json({
        status: 'otp-required',
        message: 'Verify your mobile number with the OTP to continue.',
        user: publicUser(user),
      })
    }

    if (status === 'pending') {
      return res.status(202).json({
        status: 'pending',
        message: 'Your request was submitted and is waiting for administrator approval.',
        user: publicUser(user),
      })
    }

    user.authVersion = 0
    setSessionCookie(res, user)
    return res.status(201).json({ status: 'ok', user: publicUser(user) })
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ status: 'error', message: 'An account with this email already exists.' })
    }
    return next(error)
  }
}

export async function login(req, res, next) {
  try {
    const rawIdentifier = typeof req.body.email === 'string'
      ? req.body.email.trim()
      : typeof req.body.identifier === 'string'
        ? req.body.identifier.trim()
        : ''
    const isMobile = mobilePattern.test(rawIdentifier)
    const email = normalizedEmail(rawIdentifier)
    const { password } = req.body
    if ((!isMobile && !emailPattern.test(email)) || typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 72) {
      return res.status(400).json({ status: 'error', code: 'INVALID_CREDENTIALS', message: 'Enter a valid email or 10-digit mobile number and password.' })
    }

    const query = isMobile ? { mobile: rawIdentifier } : { email }
    const user = await User.findOne(query).select('+passwordHash +authVersion')
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ status: 'error', code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' })
    }
    if (user.status !== 'active') {
      const code = user.status === 'pending' ? 'ACCOUNT_PENDING' : user.status === 'rejected' ? 'ACCOUNT_REJECTED' : 'ACCOUNT_SUSPENDED'
      return res.status(403).json({ status: 'error', code, message: accountAvailabilityMessage(user.status) })
    }

    setSessionCookie(res, user)
    return res.json({ status: 'ok', user: publicUser(user) })
  } catch (error) {
    return next(error)
  }
}

export async function logout(req, res, next) {
  try {
    req.user.authVersion += 1
    await req.user.save()
    clearSessionCookie(res)
    return res.json({ status: 'ok', message: 'You have been signed out.' })
  } catch (error) {
    return next(error)
  }
}

export function getCurrentUser(req, res) {
  return res.json({ status: 'ok', user: publicUser(req.user) })
}

export async function updateProfile(req, res, next) {
  try {
    const hasName = Object.hasOwn(req.body, 'fullName')
    const hasLang = Object.hasOwn(req.body, 'preferredLanguage')

    if (!hasName && !hasLang) {
      return res.status(400).json({ status: 'error', code: 'PROFILE_EMPTY_UPDATE', message: 'Provide a name or preferred language to update.' })
    }

    if (hasName) {
      const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : ''
      if (fullName.length < 2 || fullName.length > 100) {
        return res.status(400).json({ status: 'error', code: 'INVALID_NAME', message: 'Enter a name between 2 and 100 characters.' })
      }
      req.user.fullName = fullName
    }

    if (hasLang) {
      const lang = typeof req.body.preferredLanguage === 'string' ? req.body.preferredLanguage.trim() : ''
      if (!SUPPORTED_LANGUAGES.includes(lang)) {
        return res.status(400).json({ status: 'error', code: 'INVALID_LANGUAGE', message: 'Choose a supported language: en, gu, or hi.' })
      }
      req.user.preferredLanguage = lang
    }

    await req.user.save()
    return res.json({ status: 'ok', user: publicUser(req.user) })
  } catch (error) {
    return next(error)
  }
}

export async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body
    if (!isValidPassword(newPassword)) {
      return res.status(400).json({ status: 'error', message: 'New password must be 10–72 characters long.' })
    }
    if (typeof currentPassword !== 'string' || Buffer.byteLength(currentPassword, 'utf8') > 72) {
      return res.status(400).json({ status: 'error', message: 'Enter your current password.' })
    }

    const user = await User.findById(req.user.id).select('+passwordHash +authVersion')
    if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      return res.status(400).json({ status: 'error', message: 'Current password is incorrect.' })
    }
    if (await bcrypt.compare(newPassword, user.passwordHash)) {
      return res.status(400).json({ status: 'error', message: 'Choose a password you have not used before.' })
    }

    user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS)
    user.authVersion += 1
    await user.save()
    clearSessionCookie(res)
    return res.json({ status: 'ok', message: 'Password changed. Sign in again with your new password.' })
  } catch (error) {
    return next(error)
  }
}

export async function requestPasswordReset(req, res, next) {
  try {
    const email = normalizedEmail(req.body.email)
    if (!emailPattern.test(email) || email.length > 254) {
      return res.status(400).json({ status: 'error', message: 'Enter a valid email address.' })
    }

    const user = await User.findOne({ email }).select('+passwordResetTokenHash +passwordResetExpiresAt')
    const response = {
      status: 'ok',
      message: 'If an active account exists for this address, the reset request has been accepted.',
    }

    if (user?.status === 'active') {
      const token = crypto.randomBytes(32).toString('hex')
      user.passwordResetTokenHash = hashResetToken(token)
      user.passwordResetExpiresAt = new Date(Date.now() + 15 * 60 * 1000)
      await user.save()

      if (process.env.NODE_ENV !== 'production' && process.env.DEMO_RESET_ENABLED === 'true') {
        response.demoResetToken = token
        response.demoOnly = true
      }
    }

    return res.json(response)
  } catch (error) {
    return next(error)
  }
}

export async function resetPassword(req, res, next) {
  try {
    const email = normalizedEmail(req.body.email)
    const { token, newPassword } = req.body
    if (!emailPattern.test(email) || typeof token !== 'string' || token.length !== 64) {
      return res.status(400).json({ status: 'error', message: 'The reset link is invalid or has expired.' })
    }
    if (!isValidPassword(newPassword)) {
      return res.status(400).json({ status: 'error', message: 'New password must be 10–72 characters long.' })
    }

    const user = await User.findOneAndUpdate(
      {
        email,
        passwordResetTokenHash: hashResetToken(token),
        passwordResetExpiresAt: { $gt: new Date() },
        status: 'active',
      },
      {
        $set: { passwordHash: await bcrypt.hash(newPassword, BCRYPT_ROUNDS) },
        $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1 },
        $inc: { authVersion: 1 },
      },
      { returnDocument: 'after', runValidators: true },
    )

    if (!user) {
      return res.status(400).json({ status: 'error', message: 'The reset link is invalid or has expired.' })
    }

    return res.json({ status: 'ok', message: 'Password reset complete. You can now sign in.' })
  } catch (error) {
    return next(error)
  }
}

export async function requestMobileOtp(req, res, next) {
  try {
    const mobile = typeof req.body.mobile === 'string' ? req.body.mobile.trim() : ''
    if (!mobilePattern.test(mobile)) {
      return res.status(400).json({ status: 'error', message: 'Enter a valid 10-digit mobile number.' })
    }
    const user = await User.findOne({ mobile }).select('+otpHash +otpExpiresAt +otpAttempts')
    if (!user) {
      return res.status(404).json({ status: 'error', message: 'No account found for this mobile number.' })
    }
    const otp = String(crypto.randomInt(100000, 999999))
    user.otpHash = await bcrypt.hash(otp, 8)
    user.otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MS)
    user.otpAttempts = 0
    await user.save()

    const payload = {
      status: 'ok',
      expiresInSeconds: OTP_EXPIRY_MS / 1000,
      message: 'OTP generated and valid for 5 minutes.',
    }
    if (process.env.NODE_ENV !== 'production') {
      payload.demoOtp = otp
      payload.demoOnly = true
    }
    return res.json(payload)
  } catch (error) {
    return next(error)
  }
}

export async function verifyMobileOtp(req, res, next) {
  try {
    const mobile = typeof req.body.mobile === 'string' ? req.body.mobile.trim() : ''
    const otp = typeof req.body.otp === 'string' ? req.body.otp.trim() : ''
    if (!mobilePattern.test(mobile) || !/^[0-9]{6}$/.test(otp)) {
      return res.status(400).json({ status: 'error', message: 'Enter a valid 10-digit mobile number and 6-digit OTP.' })
    }
    const user = await User.findOne({ mobile }).select('+otpHash +otpExpiresAt +otpAttempts')
    if (!user || !user.otpHash || !user.otpExpiresAt) {
      return res.status(400).json({ status: 'error', message: 'Request a new OTP first.' })
    }
    if (user.otpAttempts >= OTP_MAX_ATTEMPTS) {
      return res.status(429).json({ status: 'error', message: 'Too many wrong OTP attempts. Request a new OTP.' })
    }
    if (user.otpExpiresAt < new Date()) {
      return res.status(400).json({ status: 'error', message: 'OTP expired. Request a new OTP.' })
    }
    const valid = await bcrypt.compare(otp, user.otpHash)
    if (!valid) {
      user.otpAttempts += 1
      await user.save()
      return res.status(400).json({ status: 'error', message: 'Incorrect OTP. Please try again.' })
    }
    user.mobileVerified = true
    user.otpHash = undefined
    user.otpExpiresAt = undefined
    user.otpAttempts = 0
    await user.save()
    if (user.status === 'active') {
      setSessionCookie(res, user)
    }
    return res.json({ status: 'ok', message: 'Mobile number verified.', user: publicUser(user) })
  } catch (error) {
    return next(error)
  }
}
