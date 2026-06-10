// FAQ accordion: one open at a time, max-height transition, plus rotates 45°
// via the .is-open class, ARIA wired.
export function initAccordion() {
  const rows = [...document.querySelectorAll('.faq-row')]
  if (!rows.length) return

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  function close(row) {
    row.classList.remove('is-open')
    row.querySelector('.faq-q').setAttribute('aria-expanded', 'false')
    const a = row.querySelector('.faq-a')
    a.style.maxHeight = '0'
    // reduced motion kills the transition, so transitionend never fires
    if (reduced) a.hidden = true
    else a.addEventListener('transitionend', () => { if (!row.classList.contains('is-open')) a.hidden = true }, { once: true })
  }

  function open(row) {
    row.classList.add('is-open')
    row.querySelector('.faq-q').setAttribute('aria-expanded', 'true')
    const a = row.querySelector('.faq-a')
    a.hidden = false
    a.style.maxHeight = `${a.scrollHeight}px`
  }

  for (const row of rows) {
    row.querySelector('.faq-q').addEventListener('click', () => {
      const isOpen = row.classList.contains('is-open')
      rows.filter((r) => r.classList.contains('is-open')).forEach(close)
      if (!isOpen) open(row)
    })
  }
}
