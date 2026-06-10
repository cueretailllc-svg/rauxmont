// One scroll listener + one rAF for the whole site. DOM parallax and WebGL
// subscribe here so everything moves on the same dt-correct exponential damp.
const DAMP = 8 // locked design token — higher starts to feel like scroll-jacking

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

const subs = new Set()
let targetY = window.scrollY
let rafId = null
let last = performance.now()

export const scrollState = {
  y: window.scrollY, // smoothed
  targetY,
  reduced,
  onFrame(fn) {
    subs.add(fn)
    start()
    return () => subs.delete(fn)
  },
}

function tick(now) {
  rafId = null
  const dt = Math.min((now - last) / 1000, 0.05)
  last = now
  scrollState.targetY = targetY
  scrollState.y = reduced
    ? targetY
    : scrollState.y + (targetY - scrollState.y) * (1 - Math.exp(-DAMP * dt))
  if (Math.abs(targetY - scrollState.y) < 0.1) scrollState.y = targetY
  for (const fn of subs) fn(dt, scrollState)
  start()
}

function start() {
  if (rafId === null && !document.hidden && subs.size) {
    rafId = requestAnimationFrame(tick)
  }
}

window.addEventListener('scroll', () => { targetY = window.scrollY }, { passive: true })
document.addEventListener('visibilitychange', () => {
  if (document.hidden && rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  } else {
    last = performance.now()
    start()
  }
})
