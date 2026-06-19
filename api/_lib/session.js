import { createHmac } from 'node:crypto'

function base64urlEncode(value) {
  return Buffer.from(value).toString('base64url')
}

function base64urlDecode(value) {
  return Buffer.from(value, 'base64url').toString('utf8')
}

function sign(payload, secret = process.env.SESSION_SECRET || '') {
  return createHmac('sha256', secret).update(payload).digest('base64url')
}

// All roles get a short 30-minute session. The portal/admin UI shows a
// "session about to expire" prompt in the final 5 minutes and silently
// refreshes the cookie (via POST /api/me) when the user confirms.
export function getSessionMaxAgeSeconds() {
  return 30 * 60
}

export function createSessionToken({ userId, role }, secret = process.env.SESSION_SECRET || '', maxAgeSeconds = getSessionMaxAgeSeconds(role)) {
  const payload = JSON.stringify({ userId, role, exp: Math.floor(Date.now() / 1000) + maxAgeSeconds })
  const encodedPayload = base64urlEncode(payload)
  return `${encodedPayload}.${sign(encodedPayload, secret)}`
}

export function verifySessionToken(token, secret = process.env.SESSION_SECRET || '') {
  const [encodedPayload, signature] = String(token || '').split('.')
  if (!encodedPayload || !signature) return null
  if (sign(encodedPayload, secret) !== signature) return null

  try {
    const payload = JSON.parse(base64urlDecode(encodedPayload))
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null
    return payload
  } catch {
    return null
  }
}
