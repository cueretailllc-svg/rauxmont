import * as THREE from 'three'
import { scrollState } from '../lib/scroll-state.js'
import { loadLandmask } from './landmask.js'
import { buildGlobe } from './globe.js'
import { buildArcs } from './arcs.js'
import { initActs } from './acts.js'
import { initInteraction } from './interaction.js'
import { TIERS, guessTier, makeRatchet } from './quality.js'

// One renderer, one transparent fixed canvas, one scene whose globe plays
// three acts down the page. ~6 draw calls; all animation is uniform-driven.
export async function createWebGLApp(canvas) {
  const reduced = scrollState.reduced
  let tierName = guessTier()
  let tier = TIERS[tierName]

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
    stencil: false,
  })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.setClearColor(0x000000, 0)

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 30)
  camera.position.z = 3.2
  const scene = new THREE.Scene()
  const root = new THREE.Group()
  scene.add(root)

  const landmask = await loadLandmask()

  let globe = null
  let arcs = null
  function build() {
    globe?.dispose()
    arcs?.dispose()
    root.clear()
    globe = buildGlobe(landmask, tier, reduced)
    arcs = buildArcs(tier, reduced)
    root.add(globe.group)
    root.add(arcs.lines)
    globe.setPixelRatio(Math.min(devicePixelRatio, tier.dpr))
    if (entrance.done) globe.setReveal(1.3)
  }

  function resize() {
    const w = innerWidth
    const h = innerHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio, tier.dpr))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }

  // --- entrance choreography (synced to the 2.8s intro overlay) ---
  const entrance = {
    playing: false,
    done: reduced,
    t: 0,
    reveal: reduced ? 1.3 : 0,
    scaleMul: reduced ? 1 : 0.92,
    rotOffset: reduced ? 0 : -0.6,
    burst: false,
    play() {
      this.playing = true
      this.t = 0
    },
    skip() {
      this.playing = false
      this.done = true
      this.reveal = 1.3
      this.scaleMul = 1
      this.rotOffset = 0
      arcs.spawnBurst(7)
    },
    update(dt) {
      if (!this.playing) return
      this.t += dt
      const c = (x) => 1 - (1 - Math.min(Math.max(x, 0), 1)) ** 3 // cubic out
      this.reveal = c(this.t / 1.6) * 1.3
      this.scaleMul = 0.92 + c((this.t - 0.3) / 1.5) * 0.08
      this.rotOffset = -0.6 * (1 - c(this.t / 1.8))
      if (this.t > 1.2 && !this.burst) {
        this.burst = true
        arcs.spawnBurst(5)
      }
      if (this.t > 2.2) {
        this.playing = false
        this.done = true
      }
    },
  }

  build()
  resize()
  window.addEventListener('resize', resize)

  const acts = initActs(camera)
  const interaction = initInteraction(reduced)
  const ratchet = makeRatchet(tierName, (name, t) => {
    tierName = name
    tier = t
    build()
    resize()
    console.info(`[rauxmont] quality ratchet → ${name}`)
  })

  let lost = false
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    lost = true
    canvas.style.display = 'none'
  })

  let time = 0
  let lastY = -1
  let rendered = false

  scrollState.onFrame((dt, s) => {
    if (lost) return
    time += dt
    entrance.update(dt)
    interaction.update(dt, performance.now() / 1000)
    const p = acts.update(dt, s.y)

    if (p.alpha < 0.004) {
      if (rendered) {
        renderer.clear()
        rendered = false
      }
      return
    }
    // reduced motion: render only when scroll position changes
    if (reduced && s.y === lastY && rendered && entrance.done) return
    lastY = s.y

    root.position.copy(p.pos)
    root.scale.setScalar(p.scale * entrance.scaleMul)
    root.rotation.set(interaction.state.tiltX, interaction.state.rotY + entrance.rotOffset, 0)

    globe.setTime(time)
    globe.setReveal(entrance.reveal)
    globe.setInk(p.ink)
    globe.setAlpha(p.alpha)
    arcs.update(dt)
    arcs.setMaxAlive(p.alive)
    arcs.setInk(p.ink)
    arcs.setAlpha(p.alpha * p.arcMul)

    renderer.render(scene, camera)
    rendered = true
    if (!reduced) ratchet(dt)
  })

  return { entrance }
}
