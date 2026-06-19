import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { json, requireAdmin } from './_shared.js'

const termsSchema = z.object({
  shareClass: z.string().optional(),
  ppsFullBlock: z.number().optional(),
  blockSizeM: z.number().optional(),
  ppsSmaller: z.number().optional(),
  lastRoundPPS: z.number().optional(),
  lastRoundValuation: z.string().optional(),
  premiumToLastRound: z.string().optional(),
  structure: z.array(z.string()).optional(),
})

const updateSchema = z.object({
  dealId: z.string().uuid(),
  title: z.string().trim().min(1).max(300).optional(),
  summary: z.string().trim().min(1).optional(),
  sector: z.string().trim().max(100).optional(),
  type: z.enum(['primary', 'secondary', 'both']).optional(),
  minimumCheck: z.number().int().nonnegative().optional(),
  targetCloseDate: z.string().optional(),
  status: z.enum(['draft', 'live', 'closing_soon', 'closed']).optional(),
  logoDomain: z.string().trim().max(200).optional(),
  terms: termsSchema.optional(),
})

const createSchema = z.object({
  title: z.string().trim().min(1).max(300),
  summary: z.string().trim().min(1),
  sector: z.string().trim().max(100).optional(),
  type: z.enum(['primary', 'secondary', 'both']).optional(),
  minimumCheck: z.number().int().nonnegative().optional(),
  targetCloseDate: z.string().optional(),
  status: z.enum(['draft', 'live', 'closing_soon', 'closed']).optional(),
  logoDomain: z.string().trim().max(200).optional(),
  terms: termsSchema.optional(),
})

export async function handleAdminDealUpdate({ cookieHeader = '', sessionSecret = process.env.SESSION_SECRET || '', body, db }) {
  const auth = await requireAdmin({ cookieHeader, sessionSecret, db })
  if (auth.error) return auth.error

  const parsed = updateSchema.safeParse(body)
  if (!parsed.success) return json(400, { error: 'invalid_request' })

  const { dealId, title, summary, sector, type, minimumCheck, targetCloseDate, status, logoDomain, terms } = parsed.data

  const updates = { updated_at: new Date().toISOString() }
  if (title !== undefined) updates.title = title
  if (summary !== undefined) updates.public_summary = summary
  if (sector !== undefined) updates.sector = sector
  if (type !== undefined) updates.primary_or_secondary = type
  if (minimumCheck !== undefined) updates.minimum_check_cents = minimumCheck * 100
  if (targetCloseDate !== undefined) updates.target_close_date = targetCloseDate
  if (status !== undefined) updates.status = status
  if (logoDomain !== undefined) updates.logo_domain = logoDomain
  if (terms !== undefined) updates.deal_terms = terms

  await db.updateDeal(dealId, updates)
  return json(200, { ok: true })
}

export async function handleAdminDealCreate({ cookieHeader = '', sessionSecret = process.env.SESSION_SECRET || '', body, db }) {
  const auth = await requireAdmin({ cookieHeader, sessionSecret, db })
  if (auth.error) return auth.error

  const parsed = createSchema.safeParse(body)
  if (!parsed.success) return json(400, { error: 'invalid_request' })

  const { title, summary, sector, type, minimumCheck, targetCloseDate, status, logoDomain, terms } = parsed.data

  const row = {
    title,
    public_summary: summary,
    sector: sector ?? null,
    primary_or_secondary: type ?? 'secondary',
    minimum_check_cents: minimumCheck != null ? minimumCheck * 100 : null,
    target_close_date: targetCloseDate || null,
    status: status ?? 'draft',
    visibility_mode: 'approved_investors',
    logo_domain: logoDomain ?? null,
    deal_terms: terms ?? null,
    created_by: auth.admin?.id ?? null,
  }

  const created = await db.createDeal(row)
  return json(201, { ok: true, deal: created })
}

const deleteSchema = z.object({
  dealId: z.string().uuid(),
})

export async function handleAdminDealDelete({ cookieHeader = '', sessionSecret = process.env.SESSION_SECRET || '', body, db }) {
  const auth = await requireAdmin({ cookieHeader, sessionSecret, db })
  if (auth.error) return auth.error

  const parsed = deleteSchema.safeParse(body)
  if (!parsed.success) return json(400, { error: 'invalid_request' })

  await db.deleteDeal(parsed.data.dealId)
  return json(200, { ok: true })
}

function createSupabaseDb() {
  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  return {
    async getUserById(id) {
      const { data, error } = await client.from('users').select('id,role,status').eq('id', id).maybeSingle()
      if (error) throw error
      return data
    },
    async updateDeal(id, updates) {
      const { error } = await client.from('deals').update(updates).eq('id', id)
      if (error) throw error
    },
    async createDeal(row) {
      const { data, error } = await client.from('deals').insert(row).select('id').single()
      if (error) throw error
      return data
    },
    async deleteDeal(id) {
      const { error } = await client.from('deals').delete().eq('id', id)
      if (error) throw error
    },
  }
}

const HANDLERS = {
  POST: handleAdminDealCreate,
  PUT: handleAdminDealUpdate,
  DELETE: handleAdminDealDelete,
}

export default async function handler(req, res) {
  const handlerFn = HANDLERS[req.method]
  if (!handlerFn) {
    res.status(405).json({ error: 'method_not_allowed' })
    return
  }
  try {
    const result = await handlerFn({
      cookieHeader: req.headers?.cookie || '',
      body: req.body,
      db: createSupabaseDb(),
    })
    res.status(result.status).json(result.body)
  } catch (error) {
    console.error('admin deal request failed', { method: req.method, message: error.message })
    res.status(500).json({ error: 'internal_error' })
  }
}
