// Full-screen menu overlay: circle clip-path wipe from the burger, focus trap,
// Esc to close, body scroll lock, staggered link entrance (CSS-driven).
export function initMenu() {
  const toggle = document.querySelector('[data-menu-toggle]')
  const menu = document.getElementById('menu')
  if (!toggle || !menu) return

  const links = menu.querySelectorAll('a')
  links.forEach((a, i) => { a.style.transitionDelay = `${0.12 + i * 0.04}s` })

  let open = false
  function setOpen(v) {
    open = v
    menu.classList.toggle('is-open', v)
    menu.setAttribute('aria-hidden', String(!v))
    toggle.setAttribute('aria-expanded', String(v))
    document.body.style.overflow = v ? 'hidden' : ''
    document.body.classList.toggle('menu-open', v)
    if (v) links[0]?.focus({ preventScroll: true })
    else toggle.focus({ preventScroll: true })
    if (!v) links.forEach((a) => { a.style.transitionDelay = '0s' })
    else links.forEach((a, i) => { a.style.transitionDelay = `${0.12 + i * 0.04}s` })
  }

  toggle.addEventListener('click', () => setOpen(!open))
  menu.addEventListener('click', (e) => {
    if (e.target.closest('[data-menu-link]')) setOpen(false)
  })
  // the bar stays clickable above the overlay — its anchors must close the menu
  document.querySelectorAll('.bar-mark, .bar-contact').forEach((a) =>
    a.addEventListener('click', () => { if (open) setOpen(false) }))
  document.addEventListener('keydown', (e) => {
    if (!open) return
    if (e.key === 'Escape') setOpen(false)
    if (e.key === 'Tab') {
      // trap includes the burger (lives in the z-65 bar, outside #menu) so the
      // close control stays keyboard-reachable while the menu is open
      const focusables = [toggle, ...menu.querySelectorAll('a')]
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault() }
      else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault() }
    }
  })
}
