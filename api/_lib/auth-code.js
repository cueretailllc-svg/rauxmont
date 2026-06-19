export function createNumericOtp() {
  return String(Math.floor(100000 + Math.random() * 900000))
}

function withinLastHour(row, now) {
  return new Date(row.created_at).getTime() >= now.getTime() - 60 * 60 * 1000
}

export function canRequestCode({ recentCodes = [], recentIpCodes = [], now = new Date() }) {
  const emailCodesLastHour = recentCodes.filter(row => withinLastHour(row, now))
  const ipCodesLastHour = recentIpCodes.filter(row => withinLastHour(row, now))

  if (emailCodesLastHour.length > 0) {
    const latest = emailCodesLastHour
      .map(row => new Date(row.created_at).getTime())
      .sort((a, b) => b - a)[0]
    if (latest > now.getTime() - 60 * 1000) {
      return { allowed: false, reason: 'resend_cooldown' }
    }
  }

  if (emailCodesLastHour.length >= 5) {
    return { allowed: false, reason: 'email_rate_limited' }
  }

  if (ipCodesLastHour.length >= 20) {
    return { allowed: false, reason: 'ip_rate_limited' }
  }

  return { allowed: true }
}
