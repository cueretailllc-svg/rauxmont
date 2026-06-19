import { createClient } from '@supabase/supabase-js'
import { parse, serialize } from 'cookie'
import { createSessionToken, getSessionMaxAgeSeconds, verifySessionToken } from './_lib/session.js'

function json(status, body, cookie = null) {
  return { status, body, cookie }
}

export async function handleMe({ cookieHeader = '', sessionSecret = process.env.SESSION_SECRET || '', db }) {
  const cookies = parse(cookieHeader || '')
  const session = verifySessionToken(cookies.rauxmont_session, sessionSecret)
  if (!session?.userId) return json(401, { error: 'unauthorized' })

  const user = await db.getUserById(session.userId)
  if (!user) return json(401, { error: 'unauthorized' })

  return json(200, {
    user: {
      id: user.id,
      email: user.email,
      firstName: user.first_name,
      lastName: user.last_name,
      role: user.role,
      status: user.status,
      termsVersion: user.terms_accepted_version || null,
    },
    sessionExpiresAt: session.exp || null,
  })
}

// Re-issues a fresh session cookie for the currently-authenticated user.
// Backs the "I'm still here" button on the session-timeout prompt. Only works
// while the current session is still valid — an expired session can't refresh.
export function handleRefresh({ cookieHeader = '', sessionSecret = process.env.SESSION_SECRET || '' }) {
  const cookies = parse(cookieHeader || '')
  const session = verifySessionToken(cookies.rauxmont_session, sessionSecret)
  if (!session?.userId) return json(401, { error: 'unauthorized' })

  const maxAge = getSessionMaxAgeSeconds(session.role)
  const token = createSessionToken({ userId: session.userId, role: session.role }, sessionSecret, maxAge)
  const expiresAt = Math.floor(Date.now() / 1000) + maxAge
  const cookie = serialize('rauxmont_session', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge,
  })
  return json(200, { ok: true, expiresAt }, cookie)
}

function createSupabaseDb() {
  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  return {
    async getUserById(id) {
      const { data, error } = await client
        .from('users')
        .select('id,email,first_name,last_name,role,status,terms_accepted_version')
        .eq('id', id)
        .maybeSingle()
      if (error) throw error
      return data
    },
  }
}

export default async function handler(req, res) {
  // POST refreshes the session; GET returns the current user.
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.status(405).json({ error: 'method_not_allowed' })
    return
  }

  try {
    const result = req.method === 'POST'
      ? handleRefresh({ cookieHeader: req.headers?.cookie || '' })
      : await handleMe({ cookieHeader: req.headers?.cookie || '', db: createSupabaseDb() })
    if (result.cookie) res.setHeader('Set-Cookie', result.cookie)
    res.setHeader('Cache-Control', 'no-store')
    res.status(result.status).json(result.body)
  } catch (error) {
    console.error('me failed', { method: req.method, message: error.message })
    res.status(500).json({ error: 'internal_error' })
  }
}
