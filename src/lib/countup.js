// Count-up stat numerals: [data-count data-target data-decimals]. rAF, cubic
// ease-out, 2s, tnum font so digits don't jitter. Reduced motion jumps to value.
export function initCountups() {
  const els = document.querySelectorAll('[data-count]')
  if (!els.length) return
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const fmt = (v, d) => v.toFixed(d)

  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue
        io.unobserve(e.target)
        const target = parseFloat(e.target.dataset.target)
        const decimals = parseInt(e.target.dataset.decimals || '0', 10)
        if (reduced) {
          e.target.textContent = fmt(target, decimals)
          continue
        }
        const t0 = performance.now()
        const step = (now) => {
          const p = Math.min((now - t0) / 2000, 1)
          const eased = 1 - (1 - p) ** 3
          e.target.textContent = fmt(target * eased, decimals)
          if (p < 1) requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      }
    },
    { threshold: 0.6 },
  )
  els.forEach((el) => io.observe(el))
}
