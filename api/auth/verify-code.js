import { createClient } from '@supabase/supabase-js'
import { serialize } from 'cookie'
import { z } from 'zod'
import { hashOtp, isSixDigitCode, normalizeEmail, safeEqual } from '../_lib/crypto.js'
import { createSessionToken, getSessionMaxAgeSeconds } from '../_lib/session.js'

const verifySchema = z.object({
  email: z.string().trim().email().max(254),
  code: z.string().regex(/^\d{6}$/),
})

function json(status, body, cookies = []) {
  return { status, body, cookies }
}

function parseEmailList(value) {
  if (Array.isArray(value)) return value.map(normalizeEmail).filter(Boolean)
  return String(value || '').split(',').map(normalizeEmail).filter(Boolean)
}

function roleForEmail(email, { superAdminEmails = process.env.SUPER_ADMIN_EMAILS, adminEmails = process.env.ADMIN_EMAILS } = {}) {
  const normalized = normalizeEmail(email)
  if (parseEmailList(superAdminEmails).includes(normalized)) return 'super_admin'
  if (parseEmailList(adminEmails).includes(normalized)) return 'admin'
  return 'investor'
}

function statusAfterVerification(user, role) {
  if (role === 'admin' || role === 'super_admin') return 'approved_for_portal'
  if (user?.status === 'approved_for_portal' || user?.status === 'pending_review' || user?.status === 'denied' || user?.status === 'suspended') return user.status
  return 'self_accreditation_incomplete'
}

function nextRouteForUser(user) {
  if (user.role === 'admin' || user.role === 'super_admin') return '/admin'
  if (user.status === 'approved_for_portal') return '/portal'
  if (user.status === 'pending_review') return '/investor-login#pending'
  if (user.status === 'denied' || user.status === 'suspended') return '/investor-login#access-unavailable'
  return '/investor-login#self-accredit'
}

function sessionCookie(value, role) {
  const maxAge = getSessionMaxAgeSeconds(role)
  return {
    name: 'rauxmont_session',
    value,
    serialized: serialize('rauxmont_session', value, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge,
    }),
  }
}

export async function handleVerifyCode({
  body,
  now = new Date(),
  pepper = process.env.OTP_PEPPER || '',
  sessionSecret = process.env.SESSION_SECRET || '',
  db,
  superAdminEmails = process.env.SUPER_ADMIN_EMAILS,
  adminEmails = process.env.ADMIN_EMAILS,
}) {
  const parsed = verifySchema.safeParse(body)
  if (!parsed.success || !isSixDigitCode(body?.code)) return json(400, { error: 'invalid_request' })

  const email = normalizeEmail(parsed.data.email)
  const code = await db.getLatestCode(email)
  if (!code) return json(400, { error: 'code_not_found' })
  if (code.consumed_at) return json(400, { error: 'code_consumed' })
  if (new Date(code.expires_at).getTime() <= now.getTime()) return json(400, { error: 'code_expired' })
  if ((code.attempt_count || 0) >= 5) return json(400, { error: 'too_many_attempts' })

  const expectedHash = hashOtp(email, parsed.data.code, pepper)
  if (!safeEqual(code.code_hash, expectedHash)) {
    await db.incrementAttempts(code.id)
    return json(400, { error: 'invalid_code' })
  }

  await db.consumeCode(code.id)

  const currentUser = await db.getUserByEmail(email)
  if (!currentUser) return json(400, { error: 'user_not_found' })

  const role = roleForEmail(email, { superAdminEmails, adminEmails })
  const status = statusAfterVerification(currentUser, role)
  const user = await db.updateUserAfterVerification({ email, role, status })
  // Best-effort: record the sign-in time. Never block login on it (the column
  // may not exist yet, or the call may be absent in tests).
  try { await db.recordLastLogin?.(user.id) } catch { /* non-fatal */ }
  const sessionRole = user.role || role
  const token = createSessionToken({ userId: user.id, role: sessionRole }, sessionSecret, getSessionMaxAgeSeconds(sessionRole))
  const cookie = sessionCookie(token, sessionRole)

  return json(200, { ok: true, next: nextRouteForUser({ ...user, role: sessionRole, status }) }, [cookie])
}

function createSupabaseDb() {
  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  return {
    async getLatestCode(email) {
      const { data, error } = await client
        .from('auth_codes')
        .select('id,email,code_hash,expires_at,consumed_at,attempt_count')
        .eq('email', email)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (error) throw error
      return data
    },
    async incrementAttempts(id) {
      const { data, error: fetchError } = await client
        .from('auth_codes')
        .select('attempt_count')
        .eq('id', id)
        .single()
      if (fetchError) throw fetchError
      const { error } = await client
        .from('auth_codes')
        .update({ attempt_count: (data?.attempt_count || 0) + 1 })
        .eq('id', id)
      if (error) throw error
    },
    async consumeCode(id) {
      const { error } = await client
        .from('auth_codes')
        .update({ consumed_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error
    },
    async getUserByEmail(email) {
      const { data, error } = await client
        .from('users')
        .select('id,email,role,status')
        .eq('email', email)
        .maybeSingle()
      if (error) throw error
      return data
    },
    async recordLastLogin(id) {
      const { error } = await client
        .from('users')
        .update({ last_login_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error
    },
    async updateUserAfterVerification({ email, role, status }) {
      const { data, error } = await client
        .from('users')
        .update({ role, status, email_verified_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq('email', email)
        .select('id,email,first_name,last_name,role,status,email_verified_at')
        .single()
      if (error) throw error
      return data
    },
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method_not_allowed' })
    return
  }

  try {
    const result = await handleVerifyCode({ body: req.body, db: createSupabaseDb() })
    for (const cookie of result.cookies || []) res.setHeader('Set-Cookie', cookie.serialized)
    res.status(result.status).json(result.body)
  } catch (error) {
    console.error('verify-code failed', { message: error.message })
    res.status(500).json({ error: 'internal_error' })
  }
}
