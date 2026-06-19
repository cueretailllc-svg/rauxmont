import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { json, requireApprovedInvestor } from './_shared.js'
import { createPortalEmailer } from '../_lib/email.js'

const NOTIFY_EMAILS = ['rohan@rauxmontcapital.com', 'kieran@rauxmontcapital.com']

const actionSchema = z.object({
  dealId: z.string().min(1),
  action: z.enum(['request_materials', 'indicate_interest']),
})

const statusByAction = {
  request_materials: 'materials_requested',
  indicate_interest: 'interest_indicated',
}

export async function handlePortalDealAction({ cookieHeader = '', sessionSecret = process.env.SESSION_SECRET || '', body, db }) {
  const auth = await requireApprovedInvestor({ cookieHeader, sessionSecret, db })
  if (auth.error) return auth.error

  const parsed = actionSchema.safeParse(body)
  if (!parsed.success) return json(400, { error: 'invalid_request' })

  const deal = await db.getDealById(parsed.data.dealId)
  if (!deal) return json(404, { error: 'deal_not_found' })
  if (deal.status === 'closed' || deal.status === 'draft') return json(400, { error: 'deal_unavailable' })

  const status = statusByAction[parsed.data.action]
  await db.upsertDealPermission({
    deal_id: parsed.data.dealId,
    user_id: auth.user.id,
    status,
  })
  await db.insertAuditEvent({
    actor_user_id: auth.user.id,
    target_user_id: auth.user.id,
    event_type: `portal_deal_${parsed.data.action}`,
    metadata: { deal_id: parsed.data.dealId, status },
  })

  const emailer = createPortalEmailer()
  await Promise.allSettled(
    NOTIFY_EMAILS.map(to =>
      emailer.sendDealInterestNotification({
        to,
        investorEmail: auth.user.email,
        dealTitle: deal.title,
        action: parsed.data.action,
      })
    )
  )

  return json(200, { ok: true, status })
}

function createSupabaseDb() {
  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  return {
    async getUserById(id) {
      const { data, error } = await client.from('users').select('id,email,role,status').eq('id', id).maybeSingle()
      if (error) throw error
      return data
    },
    async getDealById(id) {
      const { data, error } = await client.from('deals').select('id,title,status').eq('id', id).maybeSingle()
      if (error) throw error
      return data
    },
    async upsertDealPermission(row) {
      const { error } = await client
        .from('deal_permissions')
        .upsert(row, { onConflict: 'deal_id,user_id' })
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
    const result = await handlePortalDealAction({ cookieHeader: req.headers?.cookie || '', body: req.body, db: createSupabaseDb() })
    res.status(result.status).json(result.body)
  } catch (error) {
    console.error('portal deal action failed', { message: error.message })
    res.status(500).json({ error: 'internal_error' })
  }
}
