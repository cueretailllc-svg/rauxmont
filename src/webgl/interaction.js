// Drag-to-spin with inertia + idle auto-rotation, no OrbitControls.
// Listens on the [data-globe-drag] hit zones (the canvas itself stays
// pointer-events:none so it never blocks the page).
export function initInteraction(reduced) {
  const state = {
    rotY: 0,
    tiltX: 0.12,
    velY: 0,
    idleWeight: 1,
    dragging: false,
  }
  if (reduced) return { state, update() {} }

  let lastX = 0
  let lastY = 0
  let lastInteraction = -10

  for (const zone of document.querySelectorAll('[data-globe-drag]')) {
    zone.style.touchAction = 'pan-y'
    zone.addEventListener('pointerdown', (e) => {
      state.dragging = true
      lastX = e.clientX
      lastY = e.clientY
      zone.setPointerCapture(e.pointerId)
    })
    zone.addEventListener('pointermove', (e) => {
      if (!state.dragging) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      lastX = e.clientX
      lastY = e.clientY
      state.rotY += dx * 0.0042
      state.velY = dx * 0.12
      state.tiltX = Math.min(0.5, Math.max(-0.5, state.tiltX + dy * 0.002))
      lastInteraction = performance.now() / 1000
    })
    const end = () => { state.dragging = false }
    zone.addEventListener('pointerup', end)
    zone.addEventListener('pointercancel', end)
  }

  function update(dt, now) {
    if (!state.dragging) {
      state.rotY += state.velY * dt
      state.velY *= Math.exp(-3 * dt)
      // tilt spring-returns to the rest band
      state.tiltX += (0.12 - state.tiltX) * (1 - Math.exp(-1.5 * dt))
    }
    // idle rotation blends back in 2s after the last touch
    const since = now - lastInteraction
    const target = state.dragging ? 0 : Math.min(Math.max((since - 2) / 2, 0), 1)
    state.idleWeight += (target - state.idleWeight) * (1 - Math.exp(-1.2 * dt))
    state.rotY += 0.04 * state.idleWeight * dt
  }

  return { state, update }
}
