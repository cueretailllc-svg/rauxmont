// Scroll-spy: active section = last [data-spy] section whose top has passed
// 30% of the viewport. Single emitter for the header label, header inversion,
// and the html-level theme that the cursor and WebGL read.
export function initScrollspy() {
  const bar = document.getElementById('bar')
  const out = document.querySelector('[data-spy-out]')
  const sections = [...document.querySelectorAll('section[data-spy]')]
  if (!bar || !sections.length) return

  let offsets = []
  function measure() {
    offsets = sections.map((s) => ({
      label: s.dataset.spy,
      dark: s.hasAttribute('data-dark-bg'),
      top: s.getBoundingClientRect().top + window.scrollY,
    }))
  }
  measure()
  window.addEventListener('resize', measure)
  new ResizeObserver(measure).observe(document.body)

  let current = ''
  function update() {
    const probe = window.scrollY + window.innerHeight * 0.3
    let active = offsets[0]
    for (const o of offsets) if (o.top <= probe) active = o
    if (active.label !== current) {
      current = active.label
      if (out) {
        out.style.opacity = '0'
        setTimeout(() => {
          out.textContent = active.label
          out.style.opacity = '1'
        }, 150)
      }
      bar.classList.toggle('bar-dark', active.dark)
      document.documentElement.dataset.theme = active.dark ? 'dark' : 'light'
    }
  }
  update()
  window.addEventListener('scroll', update, { passive: true })
}
