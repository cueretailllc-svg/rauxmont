import { parse } from 'cookie'
import { verifySessionToken } from '../_lib/session.js'

export function json(status, body) {
  return { status, body }
}

export async function requireAdmin({ cookieHeader = '', sessionSecret = process.env.SESSION_SECRET || '', db }) {
  const cookies = parse(cookieHeader || '')
  const session = verifySessionToken(cookies.rauxmont_session, sessionSecret)
  if (!session?.userId) return { error: json(401, { error: 'unauthorized' }) }

  const admin = await db.getUserById(session.userId)
  if (!admin) return { error: json(401, { error: 'unauthorized' }) }
  if (admin.role !== 'admin' && admin.role !== 'super_admin') return { error: json(403, { error: 'forbidden' }) }

  return { admin }
}

export function mapRequest(row) {
  const accreditation = Array.isArray(row.self_accreditations) ? row.self_accreditations[0] : row.self_accreditations
  return {
    id: row.id,
    email: row.email,
    firstName: row.first_name,
    lastName: row.last_name,
    status: row.status,
    createdAt: row.created_at,
    emailVerifiedAt: row.email_verified_at,
    accreditation: accreditation ? {
      selectedOption: accreditation.selected_option,
      certifiedAt: accreditation.certified_at,
    } : null,
  }
}
