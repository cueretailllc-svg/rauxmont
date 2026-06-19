import { createClient } from '@supabase/supabase-js'
import { json, requireApprovedInvestor } from './_shared.js'
import { CURRENT_TERMS_VERSION } from '../_lib/terms-version.js'

export async function handleAcceptTerms({ cookieHeader = '', sessionSecret = process.env.SESSION_SECRET || '', body, db }) {
  const auth = await requireApprovedInvestor({ cookieHeader, sessionSecret, db })
  if (auth.error) return auth.error

  const { version } = body || {}
  if (version !== CURRENT_TERMS_VERSION) {
    return json(400, { error: 'version_mismatch' })
  }

  await db.updateUserTermsVersion(auth.user.id, version)
  return json(200, { ok: true })
}

function createSupabaseDb() {
  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  return {
    async getUserById(id) {
      const { data, error } = await client.from('users').select('id,email,role,status').eq('id', id).maybeSingle()
      if (error) throw error
      return data
    },
    async updateUserTermsVersion(id, version) {
      const { error } = await client.from('users').update({ terms_accepted_version: version }).eq('id', id)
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
    const result = await handleAcceptTerms({
      cookieHeader: req.headers?.cookie || '',
      body: req.body,
      db: createSupabaseDb(),
    })
    res.status(result.status).json(result.body)
  } catch (error) {
    console.error('accept terms failed', { message: error.message })
    res.status(500).json({ error: 'internal_error' })
  }
}
