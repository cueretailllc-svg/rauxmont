import * as THREE from 'three'
import { arcsVert, arcsFrag } from './shaders.js'
import { HUBS } from './globe.js'

// Pool of great-circle arcs between hub pairs, merged into ONE LineSegments
// draw call. Per-arc lifecycle (dead → drawing → live w/ pulses → fading)
// lives entirely in a vec3 uniform array — zero geometry churn per frame.
export function buildArcs(tier, reduced) {
  const COUNT = tier.arcs
  const SEG = tier.seg

  // precompute hub-pair curves (favor long, cross-region pairs)
  const pairs = []
  let guard = 500
  while (pairs.length < COUNT && guard-- > 0) {
    const a = HUBS[Math.floor(Math.random() * HUBS.length)]
    const b = HUBS[Math.floor(Math.random() * HUBS.length)]
    if (a === b) continue
    const va = new THREE.Vector3(...a.xyz)
    const vb = new THREE.Vector3(...b.xyz)
    if (va.angleTo(vb) < 0.5) continue
    if (pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) continue
    pairs.push([a, b])
  }

  const verts = new Float32Array(COUNT * SEG * 2 * 3)
  const progress = new Float32Array(COUNT * SEG * 2)
  const arcIdx = new Float32Array(COUNT * SEG * 2)

  pairs.forEach(([a, b], ai) => {
    const va = new THREE.Vector3(...a.xyz)
    const vb = new THREE.Vector3(...b.xyz)
    const angle = va.angleTo(vb)
    const lift = 1 + 0.32 + 0.22 * (angle / Math.PI)
    const c1 = va.clone().lerp(vb, 0.33).normalize().multiplyScalar(lift)
    const c2 = va.clone().lerp(vb, 0.66).normalize().multiplyScalar(lift)
    const curve = new THREE.CubicBezierCurve3(va, c1, c2, vb)
    const pts = curve.getPoints(SEG)
    for (let s = 0; s < SEG; s++) {
      const base = (ai * SEG + s) * 2
      verts.set(pts[s].toArray(), base * 3)
      verts.set(pts[s + 1].toArray(), (base + 1) * 3)
      progress[base] = s / SEG
      progress[base + 1] = (s + 1) / SEG
      arcIdx[base] = ai
      arcIdx[base + 1] = ai
    }
  })

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3))
  geo.setAttribute('aProgress', new THREE.BufferAttribute(progress, 1))
  geo.setAttribute('aArc', new THREE.BufferAttribute(arcIdx, 1))

  const state = new Float32Array(COUNT * 3) // draw, pulseHead, alpha
  const mat = new THREE.ShaderMaterial({
    vertexShader: arcsVert(COUNT),
    fragmentShader: arcsFrag,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uArcState: { value: state },
      uColor: { value: new THREE.Color('#371b1f') },
      uAlpha: { value: 1 },
    },
  })
  const lines = new THREE.LineSegments(geo, mat)

  // CPU lifecycle
  const arcs = Array.from({ length: COUNT }, () => ({
    phase: 'dead', t: 0, life: 0, pulse: Math.random(), speed: 0.35 + Math.random() * 0.15,
  }))
  let spawnIn = 0.4
  let maxAlive = tier.alive

  function spawn() {
    const dead = arcs.filter((a) => a.phase === 'dead')
    const alive = arcs.length - dead.length
    if (!dead.length || alive >= maxAlive) return
    const a = dead[Math.floor(Math.random() * dead.length)]
    a.phase = 'drawing'
    a.t = 0
    a.life = 6 + Math.random() * 4
  }

  function update(dt) {
    if (reduced) {
      // static composition: a handful of fully drawn arcs, no pulses
      arcs.forEach((a, i) => {
        const on = i < Math.min(6, COUNT)
        state[i * 3] = on ? 1 : 0
        state[i * 3 + 1] = 0.5
        state[i * 3 + 2] = on ? 0.8 : 0
      })
      return
    }
    spawnIn -= dt
    if (spawnIn <= 0) {
      spawn()
      spawnIn = 0.7 + Math.random() * 0.7
    }
    arcs.forEach((a, i) => {
      if (a.phase === 'drawing') {
        a.t += dt / 1.2
        if (a.t >= 1) { a.phase = 'live'; a.t = 0 }
      } else if (a.phase === 'live') {
        a.t += dt
        a.pulse = (a.pulse + dt * a.speed) % 1
        if (a.t >= a.life) { a.phase = 'fading'; a.t = 0 }
      } else if (a.phase === 'fading') {
        a.t += dt / 0.9
        if (a.t >= 1) a.phase = 'dead'
      }
      const draw =
        a.phase === 'drawing' ? 1 - (1 - a.t) ** 3
        : a.phase === 'dead' ? 0 : 1
      const alpha =
        a.phase === 'fading' ? 1 - a.t
        : a.phase === 'dead' ? 0 : 1
      state[i * 3] = draw
      state[i * 3 + 1] = a.phase === 'live' ? a.pulse : -1
      state[i * 3 + 2] = alpha
    })
  }

  return {
    lines,
    update,
    spawnBurst(n) {
      for (let i = 0; i < n; i++) spawn()
      arcs.forEach((a) => { if (a.phase === 'drawing') a.t = Math.random() * 0.8 })
    },
    setMaxAlive(n) { maxAlive = n },
    setInk(color) { mat.uniforms.uColor.value.copy(color) },
    setAlpha(a) { mat.uniforms.uAlpha.value = a },
    dispose() { geo.dispose(); mat.dispose() },
  }
}
