const RESOURCE_CODE_PATTERN = /^[A-Z0-9-]{2,64}$/
const LEGACY_QR_PATTERN = /^ISWACHH:([A-Z0-9-]{2,64})$/
const PATH_QR_PATTERN = /(?:^|\/)r\/([A-Z0-9-]{2,64})(?:[?#].*)?$/i

export function buildResourceQrUrl(resourceId) {
  const baseUrl = (process.env.CLIENT_URL || process.env.CLIENT_ORIGIN || 'http://localhost:5173').replace(/\/+$/, '')
  return `${baseUrl}/r/${encodeURIComponent(resourceId)}`
}

export function extractResourceId(input) {
  if (typeof input !== 'string') return null
  const value = input.trim()
  if (!value || value.length > 500) return null

  const legacyMatch = LEGACY_QR_PATTERN.exec(value)
  if (legacyMatch) return legacyMatch[1]

  if (RESOURCE_CODE_PATTERN.test(value)) return value

  try {
    const parsed = new URL(value)
    const match = PATH_QR_PATTERN.exec(parsed.pathname)
    if (match) return match[1].toUpperCase()
  } catch {
    const match = PATH_QR_PATTERN.exec(value)
    if (match) return match[1].toUpperCase()
  }

  return null
}
