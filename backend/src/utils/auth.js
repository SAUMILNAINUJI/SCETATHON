import crypto from 'node:crypto'
import jwt from 'jsonwebtoken'

export const AUTH_COOKIE_NAME = 'iswachh_session'
export const SESSION_DURATION_SECONDS = 60 * 60 * 12

export function cookieOptions() {
  const secure = process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production'

  return {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
  }
}

export function setSessionCookie(res, user) {
  const token = jwt.sign(
    { sub: user.id, authVersion: user.authVersion },
    process.env.JWT_SECRET,
    { expiresIn: SESSION_DURATION_SECONDS },
  )

  res.cookie(AUTH_COOKIE_NAME, token, {
    ...cookieOptions(),
    maxAge: SESSION_DURATION_SECONDS * 1000,
  })
}

export function clearSessionCookie(res) {
  res.clearCookie(AUTH_COOKIE_NAME, cookieOptions())
}

export function hashResetToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex')
}

export function publicUser(user) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    mobile: user.mobile || null,
    mobileVerified: Boolean(user.mobileVerified),
    role: user.role,
    status: user.status,
    preferredLanguage: user.preferredLanguage || 'en',
    createdAt: user.createdAt,
  }
}
