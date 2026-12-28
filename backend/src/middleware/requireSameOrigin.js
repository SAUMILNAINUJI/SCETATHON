export function requireSameOrigin(req, res, next) {
  const origin = req.get('origin')
  const configuredOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173'

  if (origin !== configuredOrigin) {
    return res.status(403).json({ status: 'error', message: 'This request origin is not allowed.' })
  }

  return next()
}
