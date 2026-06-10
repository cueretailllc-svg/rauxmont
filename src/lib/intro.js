// Intro overlay: first visit per session, hard cap 2.8s, SKIP from 0.5s.
// Resolves a promise when done so the WebGL hero entrance can sync to it.
const CAP_MS = 2800

export function runIntro() {
  const el = document.getElementById('intro')
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!el || reduced || sessionStorage.getItem('rauxmont_intro')) {
    el?.remove()
    return Promise.resolve({ skipped: true })
  }
  sessionStorage.setItem('rauxmont_intro', '1')
  el.classList.add('is-on')
  el.removeAttribute('aria-hidden') // it contains the focusable SKIP button
  document.body.style.overflow = 'hidden'

  const counter = el.querySelector('[data-intro-counter]')
  const t0 = performance.now()
  const count = (now) => {
    const p = Math.min((now - t0) / 1800, 1)
    counter.textContent = String(Math.round((1 - (1 - p) ** 3) * 100)).padStart(2, '0')
    if (p < 1 && el.isConnected) requestAnimationFrame(count)
  }
  requestAnimationFrame(count)

  return new Promise((resolve) => {
    let done = false
    const finish = (skipped) => {
      if (done) return
      done = true
      el.classList.add('is-leaving')
      document.body.style.overflow = ''
      setTimeout(() => el.remove(), 600)
      resolve({ skipped })
    }
    el.querySelector('[data-intro-skip]')?.addEventListener('click', () => finish(true))
    setTimeout(() => finish(false), CAP_MS)
  })
}
