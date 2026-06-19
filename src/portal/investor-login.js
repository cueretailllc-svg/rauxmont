import { initCursor } from '../lib/cursor.js'

const REMEMBER_KEY = 'rauxmont_remembered_email'

export const ACCREDITATION_OPTIONS = [
  'A broker or dealer.',
  'A family office, with total assets exceeding $5 million.',
  'An exempt reporting advisor with the SEC.',
  'A business entity each of whose equity owners are accredited investors.',
  'A business entity, with total assets exceeding $5 million.',
  'An investment adviser registered with the SEC or any U.S. State.',
  'A business entity, with total investments exceeding $5 million.',
  'None of the above.',
]

const state = {
  email: '',
  mode: 'signup', // 'signup' | 'signin'
}

function $(selector) {
  return document.querySelector(selector)
}

function showStep(step) {
  document.body.dataset.step = step
  document.querySelectorAll('[data-step-panel]').forEach(panel => {
    panel.hidden = panel.dataset.stepPanel !== step
  })
  document.querySelectorAll('[data-step-pill]').forEach(pill => {
    pill.classList.toggle('active', pill.dataset.stepPill === step)
  })
}

function setMessage(text, tone = 'neutral') {
  const message = $('#message')
  if (!message) return
  message.textContent = text || ''
  message.dataset.tone = tone
  message.hidden = !text
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(payload.error || 'request_failed')
    error.status = response.status
    error.payload = payload
    throw error
  }
  return payload
}

function populateAccreditationOptions() {
  const root = $('#accreditation-options')
  root.innerHTML = ACCREDITATION_OPTIONS.map((option, index) => `
    <label class="choice">
      <input type="radio" name="selectedOption" value="${option.replaceAll('"', '&quot;')}" ${index === 1 ? 'checked' : ''} />
      <span>${option}</span>
    </label>
  `).join('')
}

function setMode(mode) {
  state.mode = mode
  const nameFields = $('#name-fields')
  const termsCheck = $('#terms-check')
  const termsCheckbox = $('#terms-checkbox')
  const sub = $('#account-sub')
  const signupBtn = $('#mode-signup')
  const signinBtn = $('#mode-signin')

  const termsNotice = $('#terms-update-notice')
  const rememberCheck = $('#remember-check')

  if (mode === 'signin') {
    nameFields.style.display = 'none'
    termsCheck.style.display = 'none'
    termsCheckbox.required = false
    nameFields.querySelectorAll('input').forEach(i => { i.required = false })
    sub.textContent = 'Enter your email and we\'ll send you a six-digit code to sign in.'
    signupBtn.classList.remove('active')
    signinBtn.classList.add('active')
    if (termsNotice) termsNotice.hidden = false
    if (rememberCheck) rememberCheck.style.display = ''
  } else {
    nameFields.style.display = ''
    termsCheck.style.display = ''
    termsCheckbox.required = true
    nameFields.querySelectorAll('input').forEach(i => { i.required = true })
    sub.textContent = 'No password required. Every login uses a new single-use six-digit code emailed to you.'
    signupBtn.classList.add('active')
    signinBtn.classList.remove('active')
    if (termsNotice) termsNotice.hidden = true
    if (rememberCheck) rememberCheck.style.display = 'none'
  }
}

function wireModeToggle() {
  $('#mode-signup').addEventListener('click', () => setMode('signup'))
  $('#mode-signin').addEventListener('click', () => setMode('signin'))
}

function wireCreateAccount() {
  $('#account-form').addEventListener('submit', async event => {
    event.preventDefault()
    setMessage('Sending your six-digit code…')
    const form = new FormData(event.currentTarget)
    state.email = String(form.get('email') || '').trim().toLowerCase()
    // Remember (or forget) the email on this device per the checkbox.
    try {
      if ($('#remember-checkbox')?.checked) localStorage.setItem(REMEMBER_KEY, state.email)
      else localStorage.removeItem(REMEMBER_KEY)
    } catch { /* storage unavailable — non-fatal */ }
    const body = state.mode === 'signin'
      ? { email: state.email, signinOnly: true }
      : { firstName: form.get('firstName'), lastName: form.get('lastName'), email: state.email }
    try {
      await postJson('/api/auth/request-code', body)
      $('#code-email').textContent = state.email
      showStep('code')
      setMessage('Code sent. Check your email for a six-digit Rauxmont verification code.', 'success')
    } catch (error) {
      if (error.message === 'resend_cooldown') {
        setMessage('Please wait before requesting another code.', 'error')
      } else if (error.message === 'account_not_found') {
        setMessage('No account found for that email. Create an account first.', 'error')
        setMode('signup')
      } else {
        setMessage('Could not send a code. Check your details and try again.', 'error')
      }
    }
  })
}

function wireVerifyCode() {
  $('#code-form').addEventListener('submit', async event => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setMessage('Verifying code…')
    try {
      const result = await postJson('/api/auth/verify-code', {
        email: state.email || form.get('email'),
        code: form.get('code'),
      })
      if (result.next === '/admin' || result.next === '/portal') {
        window.location.href = result.next
        return
      }
      if (result.next?.includes('pending')) {
        showStep('pending')
      } else if (result.next?.includes('access-unavailable')) {
        showStep('unavailable')
      } else {
        showStep('self-accredit')
      }
      setMessage('Email verified.', 'success')
    } catch (error) {
      setMessage('Invalid or expired code. Try again or request a new code.', 'error')
    }
  })
}

function wireSelfAccreditation() {
  $('#self-accredit-form').addEventListener('submit', async event => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setMessage('Submitting self-certification…')
    try {
      const result = await postJson('/api/onboarding/self-accredit', {
        selectedOption: form.get('selectedOption'),
        certified: form.get('certified') === 'on',
        riskAcknowledged: form.get('riskAcknowledged') === 'on',
        seedlabsAcknowledged: form.get('seedlabsAcknowledged') === 'on',
      })
      if (result.next?.includes('access-unavailable')) showStep('unavailable')
      else showStep('pending')
      setMessage('', 'success')
    } catch (error) {
      setMessage('Please select an option and accept all acknowledgements.', 'error')
    }
  })
}

function wireDemoButtons() {
  document.querySelectorAll('[data-demo-step]').forEach(button => {
    button.addEventListener('click', () => showStep(button.dataset.demoStep))
  })
}

// If the visitor already has a valid session, skip the login form and route them
// to where they belong, so returning to /investor-login doesn't force a re-login.
async function checkExistingSession() {
  try {
    const response = await fetch('/api/me', { credentials: 'include', cache: 'no-store' })
    if (!response.ok) return // 401 / not signed in — show the login form as usual
    const data = await response.json().catch(() => null)
    const user = data?.user
    if (!user) return

    if (user.role === 'admin' || user.role === 'super_admin') {
      window.location.replace('/admin')
    } else if (user.status === 'approved_for_portal') {
      window.location.replace('/portal')
    } else if (user.status === 'pending_review') {
      showStep('pending')
    } else if (user.status === 'denied' || user.status === 'suspended') {
      showStep('unavailable')
    } else {
      // Signed in but onboarding incomplete — resume self-certification.
      state.email = user.email
      showStep('self-accredit')
    }
  } catch {
    // Network error — leave the login form in place.
  }
}

initCursor()
populateAccreditationOptions()
wireModeToggle()
wireCreateAccount()
wireVerifyCode()
wireSelfAccreditation()
wireDemoButtons()
setMode('signup')

if (window.location.hash === '#pending') showStep('pending')
else if (window.location.hash === '#access-unavailable') showStep('unavailable')
else if (window.location.hash === '#self-accredit') showStep('self-accredit')
else showStep('account')

// Returning user on this device: default to sign-in with their email pre-filled,
// so they only need to request a code and enter it.
let rememberedEmail = null
try { rememberedEmail = localStorage.getItem(REMEMBER_KEY) } catch { /* storage unavailable */ }
if (rememberedEmail) {
  setMode('signin')
  const emailInput = $('#email-input')
  if (emailInput) emailInput.value = rememberedEmail
  const rememberBox = $('#remember-checkbox')
  if (rememberBox) rememberBox.checked = true
}

if (new URLSearchParams(window.location.search).get('timeout') === '1') {
  setMode('signin')
  setMessage('You were signed out after 30 minutes of inactivity. Please sign in again.', 'neutral')
} else {
  checkExistingSession()
}
