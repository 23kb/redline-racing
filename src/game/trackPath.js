import * as THREE from 'three'

// Closed circuit control points in the XZ plane (metres). A flowing "kidney" loop:
// long straights, fast sweepers, a couple of slow corners. No self-overlap (keeps the
// nearest-point lookup unambiguous for off-track + lap progress).
const CONTROL = [
  [128, 6], [96, 78], [26, 104], [-54, 92], [-118, 44],
  [-126, -30], [-86, -80], [-20, -72], [34, -96], [92, -88], [126, -48],
].map(([x, z]) => new THREE.Vector3(x, 0, z))

export const curve = new THREE.CatmullRomCurve3(CONTROL, true, 'centripetal', 0.5)
export const TRACK_WIDTH = 20
export const HALF_WIDTH = TRACK_WIDTH / 2
export const trackLength = curve.getLength()

const N = 600
const rawPoints = curve.getSpacedPoints(N) // N+1 points, last == first
const tangents = []
for (let i = 0; i <= N; i++) tangents.push(curve.getTangentAt((i % N) / N).normalize())

// Sampled centreline used for geometry AND runtime nearest-point lookups.
export const SAMPLE_COUNT = N
export const SAMPLES = []
for (let i = 0; i < N; i++) {
  SAMPLES.push({
    x: rawPoints[i].x, z: rawPoints[i].z,
    tx: tangents[i].x, tz: tangents[i].z,
    progress: i / N,
  })
}

// Nearest centreline sample to a world XZ. Brute force over 600 points (~negligible).
export function nearest(px, pz) {
  let best = 0
  let bestD = Infinity
  for (let i = 0; i < N; i++) {
    const s = SAMPLES[i]
    const dx = s.x - px
    const dz = s.z - pz
    const d = dx * dx + dz * dz
    if (d < bestD) { bestD = d; best = i }
  }
  const s = SAMPLES[best]
  return { index: best, dist: Math.sqrt(bestD), progress: s.progress, tx: s.tx, tz: s.tz, cx: s.x, cz: s.z }
}

// Spawn pose at the start line (sample 0): car forward (+Z) aligned to the tangent.
const t0 = tangents[0]
const yaw = Math.atan2(t0.x, t0.z)
export const startPosition = { x: rawPoints[0].x, y: 1.4, z: rawPoints[0].z }
export const startQuaternion = (() => {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
  return { x: q.x, y: q.y, z: q.z, w: q.w }
})()
export const startYaw = yaw

// A full lap must pass these progress gates (in order) before the finish line re-counts.
// Prevents reversing over the line to farm laps.
export const CHECKPOINTS = [0.33, 0.66]

// Guardrail segment transforms (both sides), shared by the visual rails AND their colliders.
// Intermittent on purpose: short segments with clear gaps between them ("on and off"),
// not a continuous wall — so you bump the occasional barrier rather than scrape a tunnel.
export const RAIL_LEN = 4.5
export const RAILS = (() => {
  const out = []
  const off = HALF_WIDTH + 1.6
  for (let i = 0; i < N; i += 12) {
    const s = SAMPLES[i]
    const nx = -s.tz
    const nz = s.tx
    const yaw = Math.atan2(s.tx, s.tz)
    out.push({ x: s.x + nx * off, z: s.z + nz * off, yaw })
    out.push({ x: s.x - nx * off, z: s.z - nz * off, yaw })
  }
  return out
})()
