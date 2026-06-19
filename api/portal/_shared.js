import { parse } from 'cookie'
import { verifySessionToken } from '../_lib/session.js'

export function json(status, body) {
  return { status, body }
}

export async function requireApprovedInvestor({ cookieHeader = '', sessionSecret = process.env.SESSION_SECRET || '', db }) {
  const cookies = parse(cookieHeader || '')
  const session = verifySessionToken(cookies.rauxmont_session, sessionSecret)
  if (!session?.userId) return { error: json(401, { error: 'unauthorized' }) }

  const user = await db.getUserById(session.userId)
  if (!user) return { error: json(401, { error: 'unauthorized' }) }
  if (user.status !== 'approved_for_portal' && user.role !== 'admin' && user.role !== 'super_admin') {
    return { error: json(403, { error: 'not_approved' }) }
  }

  return { user }
}

export function mapDeal(row) {
  const permission = Array.isArray(row.deal_permissions) ? row.deal_permissions[0] : row.deal_permissions
  return {
    id: row.id,
    title: row.title,
    summary: row.public_summary,
    sector: row.sector,
    stage: row.stage,
    type: row.primary_or_secondary,
    minimumCheck: typeof row.minimum_check_cents === 'number' ? Math.round(row.minimum_check_cents / 100) : row.minimum_check,
    targetCloseDate: row.target_close_date,
    status: row.status,
    visibilityMode: row.visibility_mode,
    seedlabsUrl: row.seedlabs_url,
    logoDomain: row.logo_domain || null,
    terms: row.deal_terms || null,
    permissionStatus: permission?.status || 'preview',
  }
}
