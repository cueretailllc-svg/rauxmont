// Quality tiers + one-way runtime ratchet (drops a tier when the rolling
// mean frame time exceeds 19ms; never re-promotes mid-session).
export const TIERS = {
  HIGH: { dpr: 2, land: 7000, ocean: 1500, arcs: 24, alive: 14, seg: 64, atmosphere: true },
  MID: { dpr: 1.5, land: 4500, ocean: 900, arcs: 16, alive: 10, seg: 48, atmosphere: true },
  LOW: { dpr: 1, land: 2600, ocean: 0, arcs: 10, alive: 6, seg: 32, atmosphere: false },
}
const ORDER = ['HIGH', 'MID', 'LOW']

export function guessTier() {
  if (!window.matchMedia('(pointer: fine)').matches) return 'LOW'
  const cores = navigator.hardwareConcurrency || 8
  // deviceMemory is undefined in Safari/Firefox — treat undefined as a pass
  const mem = navigator.deviceMemory ?? 8
  return cores >= 8 && mem >= 8 ? 'HIGH' : 'MID'
}

export function makeRatchet(tierName, onDrop) {
  let name = tierName
  let acc = 0
  let n = 0
  return function sample(dt) {
    acc += dt
    n++
    if (n < 120) return
    const mean = acc / n
    acc = 0
    n = 0
    const i = ORDER.indexOf(name)
    if (mean > 0.019 && i < ORDER.length - 1) {
      name = ORDER[i + 1]
      onDrop(name, TIERS[name])
    }
  }
}
