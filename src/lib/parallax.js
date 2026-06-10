import { scrollState } from './scroll-state.js'

// [data-parallax] translateY / [data-parallax-x] translateX by
// (viewport progress - 0.5) * data-speed px, on the shared smoothed scroll.
export function initParallax() {
  const els = [...document.querySelectorAll('[data-parallax], [data-parallax-x]')]
  if (!els.length || scrollState.reduced) return

  const items = els.map((el) => ({
    el,
    speed: parseFloat(el.dataset.speed || '20'),
    horizontal: el.hasAttribute('data-parallax-x'),
    top: 0,
    height: 0,
  }))

  function measure() {
    for (const it of items) {
      const r = it.el.getBoundingClientRect()
      it.top = r.top + window.scrollY
      it.height = r.height
    }
  }
  measure()
  window.addEventListener('resize', measure)
  // section heights shift when the FAQ accordion opens — re-measure on doc growth
  new ResizeObserver(measure).observe(document.body)

  const vh = () => window.innerHeight
  scrollState.onFrame((dt, s) => {
    for (const it of items) {
      const p = (s.y + vh() - it.top) / (vh() + it.height)
      if (p < -0.2 || p > 1.2) continue
      const off = (Math.min(Math.max(p, 0), 1) - 0.5) * it.speed
      it.el.style.transform = it.horizontal ? `translateX(${off}px)` : `translateY(${off}px)`
    }
  })
}
