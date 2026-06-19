import { createClient } from '@supabase/supabase-js'
import { json, mapDeal, requireApprovedInvestor } from './_shared.js'

export async function handlePortalDeals({ cookieHeader = '', sessionSecret = process.env.SESSION_SECRET || '', db }) {
  const auth = await requireApprovedInvestor({ cookieHeader, sessionSecret, db })
  if (auth.error) return auth.error

  const isAdmin = auth.user.role === 'admin' || auth.user.role === 'super_admin'
  const rows = await db.listVisibleDealsForUser(auth.user.id, isAdmin)
  const investments = await db.listInvestmentsForUser(auth.user.id)
  // Admins additionally get closed deals + their full investor roster, so they
  // can review/edit a closed deal and preview each investor's perspective.
  const closedDeals = isAdmin ? await db.listClosedDealsForAdmin() : []
  return json(200, { deals: rows.map(mapDeal), investments, closedDeals })
}

function createSupabaseDb() {
  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  return {
    async getUserById(id) {
      const { data, error } = await client.from('users').select('id,role,status').eq('id', id).maybeSingle()
      if (error) throw error
      return data
    },
    async listVisibleDealsForUser(userId, isAdmin = false) {
      let query = client
        .from('deals')
        .select('id,title,public_summary,sector,stage,primary_or_secondary,minimum_check_cents,target_close_date,status,visibility_mode,seedlabs_url,logo_domain,deal_terms,deal_permissions(status,user_id)')
        .in('visibility_mode', ['approved_investors', 'deal_specific'])
      // "Current opportunities" only ever lists open deals. Investors see
      // live/closing_soon; admins additionally see drafts (deals they're
      // preparing). Closed deals (e.g. confidential, already-funded SPVs) are
      // never shown in the grid for anyone — they only back the holdings view.
      if (isAdmin) query = query.neq('status', 'closed')
      else query = query.in('status', ['live', 'closing_soon'])
      const { data, error } = await query.order('created_at', { ascending: false })
      if (error) throw error

      return (data || []).map(deal => ({
        ...deal,
        deal_permissions: (deal.deal_permissions || []).filter(permission => permission.user_id === userId),
      }))
    },
    async listInvestmentsForUser(userId) {
      // Only ever returns this user's own positions. Each carries its full
      // underlying deal so the portal can open it in the same drawer as live
      // deals (and admins can edit it). Defensive: if the table doesn't exist
      // yet (pre-migration) we return [] rather than break deals.
      const { data, error } = await client
        .from('investments')
        .select('id,amount_cents,invested_on,status,carry_pct,management_fee_pct,deals(id,title,public_summary,sector,stage,primary_or_secondary,minimum_check_cents,target_close_date,status,visibility_mode,seedlabs_url,logo_domain,deal_terms)')
        .eq('user_id', userId)
        .order('invested_on', { ascending: false })
      if (error) {
        console.error('list investments failed', { message: error.message })
        return []
      }
      return (data || []).map(row => ({
        id: row.id,
        amount: row.amount_cents != null ? row.amount_cents / 100 : null,
        date: row.invested_on,
        status: row.status,
        carryPct: row.carry_pct,
        managementFeePct: row.management_fee_pct,
        deal: row.deals ? mapDeal(row.deals) : null,
      }))
    },
    async listClosedDealsForAdmin() {
      // Admin-only: every closed deal with its full investor roster. Returns
      // investor PII (name/email/amount) — callers must gate this on isAdmin.
      const { data, error } = await client
        .from('deals')
        .select('id,title,public_summary,sector,stage,primary_or_secondary,minimum_check_cents,target_close_date,status,visibility_mode,seedlabs_url,logo_domain,deal_terms,investments(amount_cents,invested_on,carry_pct,management_fee_pct,users(first_name,last_name,email))')
        .eq('status', 'closed')
        .order('created_at', { ascending: false })
      if (error) {
        console.error('list closed deals failed', { message: error.message })
        return []
      }
      return (data || []).map(d => {
        const investors = (d.investments || []).map(inv => ({
          name: [inv.users?.first_name, inv.users?.last_name].filter(Boolean).join(' ') || inv.users?.email || '—',
          email: inv.users?.email || '',
          amount: inv.amount_cents != null ? inv.amount_cents / 100 : null,
          date: inv.invested_on,
          carryPct: inv.carry_pct,
          managementFeePct: inv.management_fee_pct,
        })).sort((a, b) => (b.amount || 0) - (a.amount || 0))
        return { deal: mapDeal(d), investors }
      })
    },
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'method_not_allowed' })
    return
  }
  try {
    const result = await handlePortalDeals({ cookieHeader: req.headers?.cookie || '', db: createSupabaseDb() })
    res.status(result.status).json(result.body)
  } catch (error) {
    console.error('portal deals failed', { message: error.message })
    res.status(500).json({ error: 'internal_error' })
  }
}
