import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import {
  changePassword,
  getCurrentUser,
  login,
  logout,
  register,
  requestMobileOtp,
  requestPasswordReset,
  resetPassword,
  updateProfile,
  verifyMobileOtp,
} from '../controllers/authController.js'
import { authenticate } from '../middleware/authenticate.js'
import { requireSameOrigin } from '../middleware/requireSameOrigin.js'

const router = Router()
function authRateLimit(limit, options = {}) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { status: 'error', message: 'Too many attempts. Please wait a few minutes and try again.' },
    ...options,
  })
}

router.post('/register', requireSameOrigin, authRateLimit(5), register)
router.post('/login', requireSameOrigin, authRateLimit(10, { skipSuccessfulRequests: true }), login)
router.post('/request-otp', requireSameOrigin, authRateLimit(5), requestMobileOtp)
router.post('/verify-otp', requireSameOrigin, authRateLimit(10), verifyMobileOtp)
router.post('/forgot-password', requireSameOrigin, authRateLimit(5), requestPasswordReset)
router.post('/reset-password', requireSameOrigin, authRateLimit(5), resetPassword)
router.get('/me', authenticate, getCurrentUser)
router.post('/logout', requireSameOrigin, authenticate, logout)
router.patch('/profile', requireSameOrigin, authenticate, updateProfile)
router.patch('/password', requireSameOrigin, authenticate, changePassword)

export default router
