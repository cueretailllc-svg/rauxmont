import { createClient } from '@supabase/supabase-js'
import { createPortalEmailer } from '../_lib/email.js'
import { z } from 'zod'
import { json, requireAdmin } from './_shared.js'

const decisionSchema = z.object({
  userId: z.string().min(1),
  decision: z.enum(['approved', 'denied', 'suspended', 'request_more_info']),
  reason: z.string().max(1000).optional(),
  notes: z.string().max(5000).optional(),
})

const statusByDecision = {
  approved: 'approved_for_portal',
  denied: 'denied',
  suspended: 'suspended',
  request_more_info: 'pending_review',
}

export async function handleAdminDecision({ cookieHeader = '', sessionSecret = process.env.SESSION_SECRET || '', body, db, emailer = {} }) {
  const auth = await requireAdmin({ cookieHeader, sessionSecret, db })
  if (auth.error) return auth.error

  const parsed = decisionSchema.safeParse(body)
  if (!parsed.success) return json(400, { error: 'invalid_request' })

  const target = await db.getUserById(parsed.data.userId)
  if (!target) return json(404, { error: 'user_not_found' })

  const nextStatus = statusByDecision[parsed.data.decision]
  await db.updateUserStatus(target.id, nextStatus)
  await db.insertAdminDecision({
    user_id: target.id,
    admin_user_id: auth.admin.id,
    decision: parsed.data.decision,
    reason: parsed.data.reason || null,
    notes: parsed.data.notes || null,
  })
  await db.insertAuditEvent({
    actor_user_id: auth.admin.id,
    target_user_id: target.id,
    event_type: `admin_decision_${parsed.data.decision}`,
    metadata: {
      resulting_status: nextStatus,
      reason: parsed.data.reason || null,
      notes: parsed.data.notes || null,
    },
  })

  if (parsed.data.decision === 'approved' && emailer.sendAccessApproved) await emailer.sendAccessApproved({ email: target.email })
  if (parsed.data.decision === 'denied' && emailer.sendAccessDenied) await emailer.sendAccessDenied({ email: target.email })
  if (parsed.data.decision === 'request_more_info' && emailer.sendRequestMoreInfo) await emailer.sendRequestMoreInfo({ email: target.email })

  return json(200, { ok: true, status: nextStatus })
}

function createSupabaseDb() {
  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  return {
    async getUserById(id) {
      const { data, error } = await client.from('users').select('id,email,role,status').eq('id', id).maybeSingle()
      if (error) throw error
      return data
    },
    async updateUserStatus(id, status) {
      const { error } = await client.from('users').update({ status, updated_at: new Date().toISOString() }).eq('id', id)
      if (error) throw error
    },
    async insertAdminDecision(row) {
      const { error } = await client.from('admin_decisions').insert(row)
      if (error) throw error
    },
    async insertAuditEvent(row) {
      const { error } = await client.from('audit_events').insert(row)
      if (error) throw error
    },
  }
}

function createEmailer() {
  return createPortalEmailer()
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method_not_allowed' })
    return
  }
  try {
    const result = await handleAdminDecision({ cookieHeader: req.headers?.cookie || '', body: req.body, db: createSupabaseDb(), emailer: createEmailer() })
    res.status(result.status).json(result.body)
  } catch (error) {
    console.error('admin decision failed', { message: error.message })
    res.status(500).json({ error: 'internal_error' })
  }
}
