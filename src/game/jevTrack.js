// The centre line the Jev driver reasons about: whichever course is loaded, measured from the
// road mesh itself. Points carry a tangent, road edges and the speed the bend allows.

import { FREE_ROAM } from './config'
import { course } from './session'

const half = FREE_ROAM ? 4.8 : 10
const TRACK = {
  pts: course.pts,
  n: course.n,
  spacing: course.spacing,
  length: course.length,
  half,
  lineScale: FREE_ROAM ? 0.5 : 1, // Laguna is half as wide, so its line choices sit closer in
  name: course.name,
}
export const track = () => TRACK
export const ready = () => TRACK.n > 8

// Nearest centre-line point to a world XZ.
export function nearestPoint(x, z) {
  const t = track()
  let best = 0
  let bestD = Infinity
  for (let i = 0; i < t.n; i++) {
    const p = t.pts[i]
    const dx = p.x - x
    const dz = p.z - z
    const d = dx * dx + dz * dz
    if (d < bestD) { bestD = d; best = i }
  }
  const p = t.pts[best]
  return { index: best, dist: Math.sqrt(bestD), cx: p.x, cz: p.z, tx: p.tx, tz: p.tz }
}

export function pointAhead(index, metres) {
  const t = track()
  return t.pts[(index + Math.round(metres / t.spacing)) % t.n]
}
