import { createClient } from '@supabase/supabase-js'
import { parse } from 'cookie'
import { z } from 'zod'
import { createPortalEmailer } from '../_lib/email.js'
import { hashValue } from '../_lib/crypto.js'
import { verifySessionToken } from '../_lib/session.js'

export const ACCREDITATION_OPTIONS = [
  'A broker or dealer.',
  'A family office, with total assets exceeding $5 million.',
  'An exempt reporting advisor with the SEC.',
  'A business entity each of whose equity owners are accredited investors.',
  'A business entity, with total assets exceeding $5 million.',
  'An investment adviser registered with the SEC or any U.S. State.',
  'A business entity, with total investments exceeding $5 million.',
  'None of the above.',
]

const selfAccreditationSchema = z.object({
  selectedOption: z.enum(ACCREDITATION_OPTIONS),
  certified: z.boolean(),
  riskAcknowledged: z.boolean(),
  seedlabsAcknowledged: z.boolean(),
})

function json(status, body) {
  return { status, body }
}

function getClientIp(req) {
  return String(req.headers?.['x-forwarded-for'] || req.headers?.['x-real-ip'] || req.socket?.remoteAddress || '').split(',')[0].trim()
}

function getUserAgent(req) {
  return String(req.headers?.['user-agent'] || '')
}

export async function handleSelfAccreditation({
  body,
  cookieHeader = '',
  sessionSecret = process.env.SESSION_SECRET || '',
  ip = '',
  userAgent = '',
  pepper = process.env.OTP_PEPPER || '',
  db,
  emailer = createPortalEmailer(),
}) {
  const cookies = parse(cookieHeader || '')
  const session = verifySessionToken(cookies.rauxmont_session, sessionSecret)
  if (!session?.userId) return json(401, { error: 'unauthorized' })

  const parsed = selfAccreditationSchema.safeParse(body)
  if (!parsed.success) return json(400, { error: 'invalid_request' })

  if (!parsed.data.certified || !parsed.data.riskAcknowledged || !parsed.data.seedlabsAcknowledged) {
    return json(400, { error: 'acknowledgements_required' })
  }

  const user = await db.getUserById(session.userId)
  if (!user) return json(401, { error: 'unauthorized' })

  const ipHash = ip ? hashValue(ip, pepper) : null
  const userAgentHash = userAgent ? hashValue(userAgent, pepper) : null

  await db.insertSelfAccreditation({
    user_id: user.id,
    selected_option: parsed.data.selectedOption,
    certified: parsed.data.certified,
    risk_acknowledged: parsed.data.riskAcknowledged,
    seedlabs_acknowledged: parsed.data.seedlabsAcknowledged,
    terms_version: 'v1',
    ip_hash: ipHash,
    user_agent_hash: userAgentHash,
  })

  await db.updateUserStatus(user.id, 'pending_review')

  await db.insertAuditEvent({
    actor_user_id: user.id,
    target_user_id: user.id,
    event_type: 'self_accreditation_submitted',
    metadata: {
      selected_option: parsed.data.selectedOption,
      resulting_status: 'pending_review',
    },
  })

  if (emailer.sendAccessReceived) {
    await emailer.sendAccessReceived({ email: user.email })
  }

  return json(200, { ok: true, next: '/investor-login#pending' })
}

function createSupabaseDb() {
  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  return {
    async getUserById(id) {
      const { data, error } = await client
        .from('users')
        .select('id,email,role,status')
        .eq('id', id)
        .maybeSingle()
      if (error) throw error
      return data
    },
    async insertSelfAccreditation(row) {
      const { error } = await client.from('self_accreditations').insert(row)
      if (error) throw error
    },
    async updateUserStatus(id, status) {
      const { error } = await client
        .from('users')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error
    },
    async insertAuditEvent(row) {
      const { error } = await client.from('audit_events').insert(row)
      if (error) throw error
    },
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method_not_allowed' })
    return
  }

  try {
    const result = await handleSelfAccreditation({
      body: req.body,
      cookieHeader: req.headers?.cookie || '',
      ip: getClientIp(req),
      userAgent: getUserAgent(req),
      db: createSupabaseDb(),
    })
    res.status(result.status).json(result.body)
  } catch (error) {
    console.error('self-accredit failed', { message: error.message })
    res.status(500).json({ error: 'internal_error' })
  }
}
