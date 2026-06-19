import { createHash, timingSafeEqual } from 'node:crypto'

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase()
}

export function isSixDigitCode(code) {
  return /^\d{6}$/.test(String(code || ''))
}

export function hashValue(value, pepper = process.env.OTP_PEPPER || '') {
  return createHash('sha256').update(`${pepper}:${String(value)}`).digest('hex')
}

export function hashOtp(email, code, pepper = process.env.OTP_PEPPER || '') {
  return hashValue(`${normalizeEmail(email)}:${code}`, pepper)
}

export function safeEqual(a, b) {
  const left = Buffer.from(String(a || ''), 'utf8')
  const right = Buffer.from(String(b || ''), 'utf8')
  if (left.length !== right.length) return false
  return timingSafeEqual(left, right)
}
