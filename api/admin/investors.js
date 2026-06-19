import { createClient } from '@supabase/supabase-js'
import { json, requireAdmin } from './_shared.js'

const allowedStatuses = new Set(['pending_review', 'approved_for_portal', 'denied', 'suspended'])

export async function handleAdminInvestors({ cookieHeader = '', sessionSecret = process.env.SESSION_SECRET || '', query = {}, db }) {
  const auth = await requireAdmin({ cookieHeader, sessionSecret, db })
  if (auth.error) return auth.error

  const status = allowedStatuses.has(query.status) ? query.status : undefined
  const investors = await db.listInvestors(status)
  return json(200, { investors })
}

function createSupabaseDb() {
  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  return {
    async getUserById(id) {
      const { data, error } = await client.from('users').select('id,role,status').eq('id', id).maybeSingle()
      if (error) throw error
      return data
    },
    async listInvestors(status) {
      const run = (cols) => {
        let q = client.from('users').select(cols).eq('role', 'investor').order('created_at', { ascending: false })
        if (status) q = q.eq('status', status)
        return q
      }
      // Prefer including last_login_at; fall back if the column isn't there yet.
      let { data, error } = await run('id,email,first_name,last_name,role,status,email_verified_at,created_at,last_login_at')
      if (error) {
        const fallback = await run('id,email,first_name,last_name,role,status,email_verified_at,created_at')
        if (fallback.error) throw fallback.error
        return fallback.data || []
      }
      return data || []
    },
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'method_not_allowed' })
    return
  }
  try {
    const result = await handleAdminInvestors({ cookieHeader: req.headers?.cookie || '', query: req.query || {}, db: createSupabaseDb() })
    res.status(result.status).json(result.body)
  } catch (error) {
    console.error('admin investors failed', { message: error.message })
    res.status(500).json({ error: 'internal_error' })
  }
}
