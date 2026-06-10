import * as THREE from 'three'

// The globe plays three "acts" down the page, driven by the smoothed scroll:
//   HERO     — maroon ink on paper, right of the H1
//   NETWORK  — paper ink on maroon, projected into the §5 grid cell
//   CONTACT  — paper ink, zoomed crop rising behind "START THE conversation."
// Between acts the canvas fades out and rendering pauses.
const INK_MAROON = new THREE.Color('#371b1f')
const INK_PAPER = new THREE.Color('#fafafa')

export function initActs(camera) {
  const defs = [
    { id: 'hero', el: document.querySelector('[data-act="hero"]'), ink: INK_MAROON, alphaMul: 1, arcMul: 0.85, alive: 10 },
    { id: 'network', el: document.querySelector('[data-act="network"]'), ink: INK_PAPER, alphaMul: 1, arcMul: 1, alive: 14 },
    { id: 'contact', el: document.querySelector('[data-act="contact"]'), ink: INK_PAPER, alphaMul: 0.6, arcMul: 0.5, alive: 6 },
  ].filter((d) => d.el)
  const anchor = document.querySelector('[data-globe-anchor]')

  // world-space height visible at the globe's depth (camera looks at origin)
  const halfH = () => Math.tan((camera.fov * Math.PI) / 360) * camera.position.z
  const ndcToWorld = (nx, ny) => new THREE.Vector3(nx * halfH() * camera.aspect, ny * halfH(), 0)

  for (const d of defs) Object.assign(d, { top: 0, height: 1 })
  let anchorRect = null

  function measure() {
    for (const d of defs) {
      const r = d.el.getBoundingClientRect()
      d.top = r.top + window.scrollY
      d.height = r.height
    }
    if (anchor) {
      const r = anchor.getBoundingClientRect()
      anchorRect = { cx: r.left + r.width / 2, cyDoc: r.top + window.scrollY + r.height / 2, w: r.width, h: r.height }
    }
  }
  measure()
  window.addEventListener('resize', measure)
  new ResizeObserver(measure).observe(document.body)

  function targetFor(d, y) {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const mobile = vw < 768
    if (d.id === 'hero') {
      const out = Math.min(Math.max(y / Math.max(d.height, 1), 0), 1) // 0→1 as hero scrolls away
      const h = halfH()
      return {
        // mobile: low and right, under the text column, so copy stays readable
        pos: mobile
          ? ndcToWorld(0.25, -0.8).add(new THREE.Vector3(0, -out * 0.5, 0))
          : ndcToWorld(0.52, -0.08).add(new THREE.Vector3(0, -out * 0.55, 0)),
        scale: h * (mobile ? 0.5 : 0.6),
      }
    }
    if (d.id === 'network' && anchorRect) {
      const ny = -(((anchorRect.cyDoc - y) / vh) * 2 - 1)
      const nx = (anchorRect.cx / vw) * 2 - 1
      const worldH = (anchorRect.h / vh) * 2 * halfH()
      const worldW = (anchorRect.w / vw) * 2 * halfH() * camera.aspect
      return { pos: ndcToWorld(nx, ny), scale: Math.max(Math.min(worldH, worldW) * 0.4, 0.4) }
    }
    if (d.id === 'contact') {
      return { pos: ndcToWorld(mobile ? 0.2 : 0.55, -0.95), scale: halfH() * (mobile ? 1.1 : 1.5) }
    }
    return { pos: new THREE.Vector3(), scale: 1 }
  }

  // current (lerped) state
  const cur = {
    pos: new THREE.Vector3(0, 0, 0),
    scale: 0.92,
    alpha: 0,
    ink: INK_MAROON.clone(),
    arcMul: 1,
    alive: 10,
    activeId: 'hero',
  }

  function update(dt, y) {
    const vh = window.innerHeight
    let best = null
    let bestW = 0
    for (const d of defs) {
      const overlap = Math.min(d.top + d.height, y + vh) - Math.max(d.top, y)
      const w = Math.min(Math.max(overlap / vh, 0), 1)
      if (w > bestW) { bestW = w; best = d }
    }

    const k = 1 - Math.exp(-5 * dt)
    if (best && bestW > 0.04) {
      const t = targetFor(best, y)
      // when switching acts while the globe is invisible, snap into place
      const snap = cur.alpha < 0.02
      cur.pos.lerp(t.pos, snap ? 1 : k)
      cur.scale += (t.scale - cur.scale) * (snap ? 1 : k)
      cur.ink.lerp(best.ink, snap ? 1 : Math.min(k * 1.4, 1))
      // hard floor at 25% overlap so the globe never ghosts over non-act sections
      const vis = Math.min(Math.max((bestW - 0.25) * 2.2, 0), 1)
      // mobile: globe is a watermark behind full-width text, never a competitor
      const mobileDim = window.innerWidth < 768 ? 0.4 : 1
      cur.alpha += (vis * best.alphaMul * mobileDim - cur.alpha) * k
      cur.arcMul += (best.arcMul - cur.arcMul) * k
      cur.alive = best.alive
      cur.activeId = best.id
    } else {
      cur.alpha += (0 - cur.alpha) * Math.min(k * 1.6, 1)
    }
    return cur
  }

  return { update, measure }
}
