import { Resend } from 'resend'

function joinUrl(baseUrl, path) {
  return `${String(baseUrl || 'https://rauxmontcapital.com').replace(/\/$/, '')}${path}`
}

export function buildAccessReceivedEmail({ baseUrl = process.env.APP_BASE_URL || 'https://rauxmontcapital.com' } = {}) {
  return {
    subject: 'Rauxmont investor access request received',
    text: [
      'Thank you for completing investor eligibility.',
      '',
      'Rauxmont reviews access requests before granting investor portal access. We will notify you if your account is approved.',
      '',
      `You can return to Rauxmont here: ${joinUrl(baseUrl, '/investor-login')}`,
    ].join('\n'),
  }
}

export function buildAccessApprovedEmail({ baseUrl = process.env.APP_BASE_URL || 'https://rauxmontcapital.com' } = {}) {
  return {
    subject: 'Your Rauxmont investor portal access is approved',
    text: [
      'Your Rauxmont investor portal access has been approved.',
      '',
      'You may now review opportunities made available to your account. Participation in any opportunity remains subject to availability, eligibility, allocation, final documentation, and Seed Labs onboarding where applicable.',
      '',
      `Open Investor Portal: ${joinUrl(baseUrl, '/portal')}`,
    ].join('\n'),
  }
}

export function buildAccessDeniedEmail() {
  return {
    subject: 'Rauxmont investor portal access',
    text: 'We are unable to provide Rauxmont investor portal access at this time.',
  }
}

export function buildRequestMoreInfoEmail({ baseUrl = process.env.APP_BASE_URL || 'https://rauxmontcapital.com' } = {}) {
  return {
    subject: 'Rauxmont investor access request',
    text: [
      'Rauxmont needs additional information before completing review of your investor access request.',
      '',
      `Return to Rauxmont: ${joinUrl(baseUrl, '/investor-login')}`,
    ].join('\n'),
  }
}

export function buildDealInterestNotificationEmail({ investorEmail, dealTitle, action }) {
  const actionLabel = action === 'indicate_interest' ? 'indicated interest in' : 'requested materials for'
  return {
    subject: `[Rauxmont Portal] Deal interest: ${dealTitle}`,
    text: [
      `${investorEmail} has ${actionLabel}:`,
      '',
      `Deal: ${dealTitle}`,
      `Action: ${action === 'indicate_interest' ? 'Indicate interest' : 'Request materials'}`,
      '',
      'Log in to the admin portal to review: https://rauxmontcapital.com/admin',
    ].join('\n'),
  }
}

export function createPortalEmailer({
  resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null,
  from = process.env.EMAIL_FROM || 'Rauxmont Capital <portal@rauxmontcapital.com>',
  baseUrl = process.env.APP_BASE_URL || 'https://rauxmontcapital.com',
} = {}) {
  async function send(to, message) {
    if (!resend) return { skipped: true }
    return resend.emails.send({ from, to, subject: message.subject, text: message.text })
  }

  return {
    sendAccessReceived({ email }) {
      return send(email, buildAccessReceivedEmail({ baseUrl }))
    },
    sendAccessApproved({ email }) {
      return send(email, buildAccessApprovedEmail({ baseUrl }))
    },
    sendAccessDenied({ email }) {
      return send(email, buildAccessDeniedEmail({ baseUrl }))
    },
    sendRequestMoreInfo({ email }) {
      return send(email, buildRequestMoreInfoEmail({ baseUrl }))
    },
    sendDealInterestNotification({ to, investorEmail, dealTitle, action }) {
      return send(to, buildDealInterestNotificationEmail({ investorEmail, dealTitle, action }))
    },
  }
}
