import jwt from 'jsonwebtoken'
import User from '../models/User.js'
import { AUTH_COOKIE_NAME, clearSessionCookie } from '../utils/auth.js'

export async function authenticate(req, res, next) {
  const token = req.cookies?.[AUTH_COOKIE_NAME]

  if (!token) {
    return res.status(401).json({ status: 'error', message: 'Please sign in to continue.' })
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET)
    if (typeof payload !== 'object' || typeof payload.sub !== 'string') {
      return res.status(401).json({ status: 'error', message: 'Your session is invalid. Please sign in again.' })
    }

    const user = await User.findById(payload.sub).select('+authVersion')
    if (!user || user.status !== 'active' || user.authVersion !== payload.authVersion) {
      clearSessionCookie(res)
      return res.status(401).json({ status: 'error', message: 'Your session has expired or your account is inactive.' })
    }

    req.user = user
    return next()
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      clearSessionCookie(res)
      return res.status(401).json({ status: 'error', message: 'Your session has expired. Please sign in again.' })
    }
    return next(error)
  }
}

export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ status: 'error', message: 'You do not have permission to access this resource.' })
    }
    return next()
  }
}
