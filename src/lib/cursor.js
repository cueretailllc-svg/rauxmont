import { scrollState } from './scroll-state.js'

const INTERACTIVE_SELECTOR = 'a, button, [data-cursor], input, textarea, select, label'
const DARK_SURFACE_SELECTOR = [
  '[data-dark-bg]',
  '.sec-dark',
  '.menu.is-open',
  '.intro.is-on',
  '.bar.bar-dark',
  '.pill-dark',
  '.pill-light',
].join(', ')

// Custom cursor: a 9px square with slow rotation and lerped follow.
// It samples the element directly under the pointer so it is white on
// burgundy/dark surfaces and burgundy on white/light surfaces, including
// dark buttons that sit inside otherwise light sections.
// Fine pointers only; reduced-motion and touch keep the native cursor.
export function initCursor() {
  if (!window.matchMedia('(pointer: fine)').matches) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  const dot = document.createElement('div')
  dot.className = 'cursor'
  dot.setAttribute('aria-hidden', 'true')
  document.body.appendChild(dot)
  document.documentElement.classList.add('has-cursor')

  let px = innerWidth / 2, py = innerHeight / 2
  let x = px, y = py, angle = 0, scale = 1, targetScale = 1
  let onDark = false

  function updateSurfaceColor(clientX, clientY) {
    if (document.body.classList.contains('menu-open') || document.body.hasAttribute('data-dark-page')) {
      onDark = true
      return
    }

    const stack = document.elementsFromPoint(clientX, clientY)
    onDark = stack.some((el) => el !== dot && el.closest(DARK_SURFACE_SELECTOR))
  }

  document.addEventListener('pointermove', (e) => {
    px = e.clientX
    py = e.clientY
    const hot = e.target.closest?.(INTERACTIVE_SELECTOR)
    targetScale = hot ? 2.2 : 1
    updateSurfaceColor(px, py)
  })
  document.addEventListener('pointerdown', () => { targetScale = 1.4 })
  document.addEventListener('pointerup', () => { targetScale = 1 })

  scrollState.onFrame((dt) => {
    const k = 1 - Math.exp(-14 * dt)
    x += (px - x) * k
    y += (py - y) * k
    scale += (targetScale - scale) * k
    angle += dt * 0.9
    updateSurfaceColor(px, py)
    dot.style.transform =
      `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${angle}rad) scale(${scale})`
    dot.classList.toggle('on-dark', onDark)
  })
}
