// Home entry: shared behaviors immediately; the WebGL app (three.js) loads
// after first paint via dynamic import so the DOM H1 is the LCP, never the canvas.
import { initShared } from './shared.js'
import { runIntro } from './lib/intro.js'

initShared()
const introDone = runIntro()

const canvas = document.getElementById('gl')
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

function webglSupported() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

if (canvas && webglSupported()) {
  const boot = async () => {
    try {
      const { createWebGLApp } = await import('./webgl/index.js')
      const app = await createWebGLApp(canvas)
      const { skipped } = await introDone
      if (reduced || skipped) app.entrance.skip()
      else app.entrance.play()
    } catch (err) {
      console.error('[rauxmont] webgl disabled:', err)
      canvas.remove()
    }
  }
  // after first paint, without blocking anything
  if ('requestIdleCallback' in window) requestIdleCallback(boot, { timeout: 1500 })
  else setTimeout(boot, 300)
} else {
  canvas?.remove()
}
