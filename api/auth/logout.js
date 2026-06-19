import { serialize } from 'cookie'

function json(status, body, cookies = []) {
  return { status, body, cookies }
}

export function handleLogout() {
  return json(200, { ok: true }, [{
    name: 'rauxmont_session',
    value: '',
    serialized: serialize('rauxmont_session', '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    }),
  }])
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method_not_allowed' })
    return
  }

  const result = handleLogout()
  for (const cookie of result.cookies) res.setHeader('Set-Cookie', cookie.serialized)
  res.status(result.status).json(result.body)
}
