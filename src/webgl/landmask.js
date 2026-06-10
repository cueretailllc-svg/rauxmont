// Loads the equirectangular landmask (rasterized from public-domain world
// polygons) and rejection-samples uniformly distributed points on the sphere.
const R = 1

export async function loadLandmask(url = '/textures/landmask.png') {
  const img = await new Promise((resolve, reject) => {
    const i = new Image()
    i.onload = () => resolve(i)
    i.onerror = reject
    i.src = url
  })
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = img.height
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(img, 0, 0)
  const data = ctx.getImageData(0, 0, c.width, c.height).data
  const W = c.width
  const H = c.height

  const isLand = (lonDeg, latDeg) => {
    const x = Math.min(W - 1, Math.max(0, Math.round(((lonDeg + 180) / 360) * W)))
    const y = Math.min(H - 1, Math.max(0, Math.round(((90 - latDeg) / 180) * H)))
    return data[(y * W + x) * 4] > 128
  }

  // uniform-on-sphere sampling: z uniform in [-1,1], lon uniform
  function sample(n, wantLand) {
    const pos = new Float32Array(n * 3)
    const lon01 = new Float32Array(n)
    const rand = new Float32Array(n)
    let i = 0
    let guard = n * 60
    while (i < n && guard-- > 0) {
      const z = Math.random() * 2 - 1
      const lonDeg = Math.random() * 360 - 180
      const latDeg = (Math.asin(z) * 180) / Math.PI
      if (latDeg < -62) continue // skip Antarctica: dead weight on a markets globe
      if (isLand(lonDeg, latDeg) !== wantLand) continue
      const [x, y, zz] = lonLatToXYZ(lonDeg, latDeg, R)
      pos[i * 3] = x
      pos[i * 3 + 1] = y
      pos[i * 3 + 2] = zz
      lon01[i] = (lonDeg + 180) / 360
      rand[i] = Math.random()
      i++
    }
    return { pos: pos.subarray(0, i * 3), lon01: lon01.subarray(0, i), rand: rand.subarray(0, i) }
  }

  return { sample, isLand }
}

export function lonLatToXYZ(lonDeg, latDeg, r = R) {
  const lat = (latDeg * Math.PI) / 180
  const lon = (lonDeg * Math.PI) / 180
  return [
    r * Math.cos(lat) * Math.cos(lon),
    r * Math.sin(lat),
    -r * Math.cos(lat) * Math.sin(lon),
  ]
}
