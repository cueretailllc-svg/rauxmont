// One-shot IntersectionObserver reveals. Elements opt in with [data-reveal];
// a [data-reveal-group] parent staggers its children i*0.1s (rows i*0.03s).
export function initReveals() {
  const els = document.querySelectorAll('[data-reveal]')
  if (!els.length) return

  for (const group of document.querySelectorAll('[data-reveal-group]')) {
    const kids = group.querySelectorAll('[data-reveal]')
    const step = kids.length >= 6 ? 0.03 : 0.1
    kids.forEach((el, i) => el.style.setProperty('--reveal-delay', `${Math.min(i * step, 0.5)}s`))
  }

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    els.forEach((el) => el.classList.add('is-in'))
    return
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add('is-in')
          io.unobserve(e.target)
        }
      }
    },
    // threshold 0: clip-path-wiped elements report near-zero intersection area
    { threshold: 0, rootMargin: '0px 0px -10% 0px' },
  )
  els.forEach((el) => io.observe(el))
}
