import * as THREE from 'three'
import { pointsVert, pointsFrag, atmoVert, atmoFrag } from './shaders.js'
import { lonLatToXYZ } from './landmask.js'

// Financial-center hubs — aligned with the §5 copy:
// "North America, Europe, the Gulf and Asia."
export const HUBS = [
  ['New York', 40.7, -74.0],
  ['San Francisco', 37.8, -122.4],
  ['Toronto', 43.7, -79.4],
  ['London', 51.5, -0.1],
  ['Zurich', 47.4, 8.5],
  ['Paris', 48.9, 2.3],
  ['Frankfurt', 50.1, 8.7],
  ['Dubai', 25.2, 55.3],
  ['Abu Dhabi', 24.5, 54.4],
  ['Riyadh', 24.7, 46.7],
  ['Singapore', 1.35, 103.8],
  ['Hong Kong', 22.3, 114.2],
  ['Tokyo', 35.7, 139.7],
  ['Seoul', 37.6, 127.0],
  ['Mumbai', 19.1, 72.9],
].map(([name, lat, lon]) => ({ name, lat, lon, xyz: lonLatToXYZ(lon, lat, 1.012) }))

function pointsMaterial(size, baseAlpha, reduced) {
  const m = makeMaterial(size, baseAlpha, reduced)
  m._base = baseAlpha
  return m
}

function makeMaterial(size, baseAlpha, reduced) {
  return new THREE.ShaderMaterial({
    vertexShader: pointsVert,
    fragmentShader: pointsFrag,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uSize: { value: size },
      uPixelRatio: { value: Math.min(devicePixelRatio, 2) },
      uMotion: { value: reduced ? 0 : 1 },
      uColor: { value: new THREE.Color('#371b1f') },
      uAlpha: { value: baseAlpha },
    },
  })
}

function buildPoints(sampled, size, baseAlpha, reduced) {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(sampled.pos, 3))
  geo.setAttribute('aLon01', new THREE.BufferAttribute(sampled.lon01, 1))
  geo.setAttribute('aRand', new THREE.BufferAttribute(sampled.rand, 1))
  return new THREE.Points(geo, pointsMaterial(size, baseAlpha, reduced))
}

// Builds the globe group: land points, sparse ocean points, hub markers,
// fresnel atmosphere shell. Returns the group plus uniform handles.
export function buildGlobe(landmask, tier, reduced) {
  const group = new THREE.Group()
  const mats = []

  const land = buildPoints(landmask.sample(tier.land, true), 3.4, 0.95, reduced)
  group.add(land)
  mats.push(land.material)

  if (tier.ocean > 0) {
    const ocean = buildPoints(landmask.sample(tier.ocean, false), 2.3, 0.22, reduced)
    group.add(ocean)
    mats.push(ocean.material)
  }

  // hub markers: brighter, larger points at the financial centers
  const hubPos = new Float32Array(HUBS.length * 3)
  const hubLon = new Float32Array(HUBS.length)
  const hubRand = new Float32Array(HUBS.length)
  HUBS.forEach((h, i) => {
    hubPos.set(h.xyz, i * 3)
    hubLon[i] = (h.lon + 180) / 360
    hubRand[i] = i / HUBS.length
  })
  const hubs = buildPoints({ pos: hubPos, lon01: hubLon, rand: hubRand }, 8.5, 1.0, reduced)
  group.add(hubs)
  mats.push(hubs.material)

  let atmoMat = null
  if (tier.atmosphere) {
    atmoMat = new THREE.ShaderMaterial({
      vertexShader: atmoVert,
      fragmentShader: atmoFrag,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      uniforms: {
        uColor: { value: new THREE.Color('#371b1f') },
        uAlpha: { value: 1 },
      },
    })
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1.12, 48, 48), atmoMat)
    group.add(shell)
  }

  return {
    group,
    setTime(t) { for (const m of mats) m.uniforms.uTime.value = t },
    setReveal(v) { for (const m of mats) m.uniforms.uReveal.value = v },
    setPixelRatio(pr) { for (const m of mats) m.uniforms.uPixelRatio.value = pr },
    setInk(color) {
      for (const m of mats) m.uniforms.uColor.value.copy(color)
      if (atmoMat) atmoMat.uniforms.uColor.value.copy(color)
    },
    setAlpha(a) {
      // scale each layer's authored base alpha (land/hubs 1.0, ocean 0.28)
      for (const m of mats) m.uniforms.uAlpha.value = a * m._base
      if (atmoMat) atmoMat.uniforms.uAlpha.value = a
    },
    dispose() {
      group.traverse((o) => {
        o.geometry?.dispose()
        o.material?.dispose()
      })
    },
  }
}
