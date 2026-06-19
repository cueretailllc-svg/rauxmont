// Shared idle/session-timeout controller for the portal and admin console.
//
// Behaviour: 30 minutes of *inactivity* signs the user out. Mouse/keyboard/
// scroll/touch activity silently resets the idle timer, so an actively-working
// user never sees the prompt. When ~5 minutes of inactivity remain, a prompt
// appears with a live countdown and an "I'm still here" button that extends the
// session for another 30 minutes. If the countdown reaches zero, the user is
// signed out.
//
// The server session cookie lasts 30 minutes. While the user is active we
// silently roll it forward (POST /api/me, throttled) so it never expires out
// from under an active session. `expiresAtMs` always tracks the real cookie
// expiry, and the effective deadline is the *earlier* of "30 min since last
// activity" and the actual cookie expiry — so the countdown is never a lie.

const IDLE_MS = 30 * 60 * 1000 // sign out after this much inactivity
const WARN_MS = 5 * 60 * 1000 // show the prompt when this much time remains
const SYNC_INTERVAL_MS = 2 * 60 * 1000 // roll the server cookie at most this often
const FALLBACK_MS = IDLE_MS

const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click']

let lastActivityMs = Date.now()
let lastSyncMs = 0 // 0 => first activity rolls the cookie (covers a stale cookie after reload)
let expiresAtMs = 0 // real server-cookie expiry
let warning = false
let loggingOut = false
let tickTimer = null

function $(selector) { return document.querySelector(selector) }

function formatRemaining(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

// Effective logout time: the earlier of "idle deadline" and the real cookie expiry.
function deadlineMs() {
  const idleDeadline = lastActivityMs + IDLE_MS
  return expiresAtMs ? Math.min(idleDeadline, expiresAtMs) : idleDeadline
}

function showModal() {
  const modal = $('#session-modal')
  if (modal && modal.style.display !== 'flex') modal.style.display = 'flex'
}

function hideModal() {
  const modal = $('#session-modal')
  if (modal) modal.style.display = 'none'
}

function tick() {
  const remaining = deadlineMs() - Date.now()
  if (remaining <= 0) {
    logout()
    return
  }
  if (remaining <= WARN_MS) {
    warning = true
    showModal()
    const countdown = $('#session-countdown')
    if (countdown) countdown.textContent = formatRemaining(remaining)
  }
}

function startTicking() {
  if (tickTimer) clearInterval(tickTimer)
  tick()
  tickTimer = setInterval(tick, 1000)
}

// Silently roll the server cookie forward (does not touch the prompt). A failed
// background sync is ignored — the tick + real cookie expiry still protect us.
async function syncCookie() {
  try {
    const response = await fetch('/api/me', { method: 'POST', credentials: 'include', cache: 'no-store' })
    if (!response.ok) return
    const data = await response.json().catch(() => ({}))
    if (data.expiresAt) expiresAtMs = data.expiresAt * 1000
  } catch {
    // ignore — background refresh
  }
}

function onActivity() {
  if (warning) return // once the prompt is up, only the button counts as "still here"
  const now = Date.now()
  lastActivityMs = now
  if (now - lastSyncMs >= SYNC_INTERVAL_MS) {
    lastSyncMs = now
    syncCookie()
  }
}

// "I'm still here" — explicit extension. Requires a successful server refresh.
async function renew() {
  const btn = $('#session-stay')
  if (btn) { btn.disabled = true; btn.textContent = 'Staying signed in…' }
  try {
    const response = await fetch('/api/me', { method: 'POST', credentials: 'include', cache: 'no-store' })
    if (!response.ok) { logout(); return }
    const data = await response.json().catch(() => ({}))
    expiresAtMs = data.expiresAt ? data.expiresAt * 1000 : Date.now() + FALLBACK_MS
    lastActivityMs = Date.now()
    lastSyncMs = Date.now()
    warning = false
    hideModal()
  } catch {
    logout()
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "I'm still here" }
  }
}

async function logout() {
  if (loggingOut) return
  loggingOut = true
  if (tickTimer) clearInterval(tickTimer)
  try {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
  } catch {
    // ignore — redirect regardless
  }
  window.location.href = '/investor-login?timeout=1'
}

export function initSessionTimeout(expiresAtSeconds) {
  expiresAtMs = expiresAtSeconds ? expiresAtSeconds * 1000 : Date.now() + FALLBACK_MS
  lastActivityMs = Date.now()
  lastSyncMs = 0 // first activity will roll the cookie to a fresh 30 minutes

  const btn = $('#session-stay')
  if (btn) btn.addEventListener('click', renew)

  ACTIVITY_EVENTS.forEach(event => document.addEventListener(event, onActivity, { passive: true }))

  // Timers throttle in background tabs — recompute immediately on return.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick() })

  startTicking()
}
