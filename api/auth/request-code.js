import { createClient } from '@supabase/supabase-js'
import { Resend } from 'resend'
import { z } from 'zod'
import { canRequestCode, createNumericOtp } from '../_lib/auth-code.js'
import { hashOtp, hashValue, normalizeEmail } from '../_lib/crypto.js'

const signupSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(254),
})

const signinSchema = z.object({
  email: z.string().trim().email().max(254),
  signinOnly: z.literal(true),
})

const requestSchema = z.union([signinSchema, signupSchema])

function json(status, body) {
  return { status, body }
}

function getClientIp(req) {
  return String(req.headers?.['x-forwarded-for'] || req.headers?.['x-real-ip'] || req.socket?.remoteAddress || '').split(',')[0].trim()
}

function getUserAgent(req) {
  return String(req.headers?.['user-agent'] || '')
}

export async function handleRequestCode({ body, ip = '', userAgent = '', now = new Date(), pepper = process.env.OTP_PEPPER || '', db, emailer }) {
  const parsed = requestSchema.safeParse(body)
  if (!parsed.success) return json(400, { error: 'invalid_request' })

  const email = normalizeEmail(parsed.data.email)
  const ipHash = ip ? hashValue(ip, pepper) : null
  const userAgentHash = userAgent ? hashValue(userAgent, pepper) : null

  const [recentCodes, recentIpCodes] = await Promise.all([
    db.getRecentCodesByEmail(email, now),
    db.getRecentCodesByIp(ipHash, now),
  ])

  const limit = canRequestCode({ recentCodes, recentIpCodes, now })
  if (!limit.allowed) return json(429, { error: limit.reason })

  const code = createNumericOtp()
  const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString()

  if (parsed.data.signinOnly) {
    const existing = await db.getUserByEmail(email)
    if (!existing) return json(404, { error: 'account_not_found' })
  } else {
    await db.upsertUser({
      email,
      first_name: parsed.data.firstName.trim(),
      last_name: parsed.data.lastName.trim(),
    })
  }

  await db.insertCode({
    email,
    code_hash: hashOtp(email, code, pepper),
    expires_at: expiresAt,
    ip_hash: ipHash,
    user_agent_hash: userAgentHash,
  })

  await emailer.sendCode({ email, code, expiresMinutes: 10 })

  return json(200, { ok: true })
}

function createSupabaseDb() {
  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  const since = now => new Date(now.getTime() - 60 * 60 * 1000).toISOString()

  return {
    async getRecentCodesByEmail(email, now) {
      const { data, error } = await client
        .from('auth_codes')
        .select('created_at')
        .eq('email', email)
        .gte('created_at', since(now))
        .order('created_at', { ascending: false })
      if (error) throw error
      return data || []
    },
    async getRecentCodesByIp(ipHash, now) {
      if (!ipHash) return []
      const { data, error } = await client
        .from('auth_codes')
        .select('created_at')
        .eq('ip_hash', ipHash)
        .gte('created_at', since(now))
        .order('created_at', { ascending: false })
      if (error) throw error
      return data || []
    },
    async getUserByEmail(email) {
      const { data } = await client.from('users').select('id').eq('email', email).maybeSingle()
      return data || null
    },
    async upsertUser(user) {
      const { error } = await client
        .from('users')
        .upsert(user, { onConflict: 'email' })
      if (error) throw error
    },
    async insertCode(row) {
      const { error } = await client.from('auth_codes').insert(row)
      if (error) throw error
    },
  }
}

function createResendEmailer() {
  const resend = new Resend(process.env.RESEND_API_KEY)
  return {
    async sendCode({ email, code, expiresMinutes }) {
      await resend.emails.send({
        from: process.env.EMAIL_FROM || 'Rauxmont Capital <portal@rauxmontcapital.com>',
        to: email,
        subject: 'Your Rauxmont verification code',
        text: `Your Rauxmont verification code is ${code}. This code expires in ${expiresMinutes} minutes. If you did not request this, you can ignore this email.`,
      })
    },
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method_not_allowed' })
    return
  }

  try {
    const result = await handleRequestCode({
      body: req.body,
      ip: getClientIp(req),
      userAgent: getUserAgent(req),
      db: createSupabaseDb(),
      emailer: createResendEmailer(),
    })
    res.status(result.status).json(result.body)
  } catch (error) {
    console.error('request-code failed', { message: error.message })
    res.status(500).json({ error: 'internal_error' })
  }
}
