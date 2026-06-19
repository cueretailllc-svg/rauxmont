import { createClient } from '@supabase/supabase-js'
import { json, mapRequest, requireAdmin } from './_shared.js'

export async function handleAdminRequests({ cookieHeader = '', sessionSecret = process.env.SESSION_SECRET || '', db }) {
  const auth = await requireAdmin({ cookieHeader, sessionSecret, db })
  if (auth.error) return auth.error

  const rows = await db.listAllRequests()
  return json(200, { requests: rows.map(mapRequest) })
}

function createSupabaseDb() {
  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  return {
    async getUserById(id) {
      const { data, error } = await client.from('users').select('id,role,status').eq('id', id).maybeSingle()
      if (error) throw error
      return data
    },
    async listAllRequests() {
      const { data, error } = await client
        .from('users')
        .select('id,email,first_name,last_name,status,created_at,email_verified_at,self_accreditations(selected_option,certified_at)')
        .in('status', ['pending_review', 'approved_for_portal', 'denied', 'suspended'])
        .order('created_at', { ascending: false })
      if (error) throw error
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
    const result = await handleAdminRequests({ cookieHeader: req.headers?.cookie || '', db: createSupabaseDb() })
    res.status(result.status).json(result.body)
  } catch (error) {
    console.error('admin requests failed', { message: error.message })
    res.status(500).json({ error: 'internal_error' })
  }
}
