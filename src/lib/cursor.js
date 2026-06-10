import { scrollState } from './scroll-state.js'

// Custom cursor: a 9px maroon square with slow rotation, lerped follow,
// 2x over interactive targets, paper-white over dark sections.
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

  document.addEventListener('pointermove', (e) => {
    px = e.clientX
    py = e.clientY
    const hot = e.target.closest('a, button, [data-cursor], input, textarea, select, label')
    targetScale = hot ? 2.2 : 1
  })
  document.addEventListener('pointerdown', () => { targetScale = 1.4 })
  document.addEventListener('pointerup', () => { targetScale = 1 })

  scrollState.onFrame((dt) => {
    const k = 1 - Math.exp(-14 * dt)
    x += (px - x) * k
    y += (py - y) * k
    scale += (targetScale - scale) * k
    angle += dt * 0.9
    dot.style.transform =
      `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${angle}rad) scale(${scale})`
    // paper cursor over dark sections AND over the maroon menu overlay
    dot.classList.toggle('on-dark',
      document.documentElement.dataset.theme === 'dark' || document.body.classList.contains('menu-open'))
  })
}
