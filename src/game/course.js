// The circuit as data: centreline, road edges, racing line and target speeds.
// Pure maths with no three.js, so the headless tests drive exactly what the game drives.
//
// Heading convention used everywhere: forward = (sin h, cos h), right = (-cos h, sin h).
// `offset` is metres to the driver's RIGHT of the centreline.

const G = 9.81

// raw: [[x, y, z, halfRight, halfLeft], ...] evenly spaced, closed, in driving order
export function buildCourse(raw, { name, grip = 1.5 }) {
  const n = raw.length
  const pts = []
  for (let i = 0; i < n; i++) {
    const [x, y, z, right, left] = raw[i]
    pts.push({ x, y, z, right, left, tx: 0, tz: 0, slope: 0, s: 0, line: 0, speed: 0, curve: 0 })
  }
  let length = 0
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n]
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1
    p.tx = (b.x - a.x) / l
    p.tz = (b.z - a.z) / l
    p.slope = (b.y - a.y) / l
    p.s = length
    length += Math.hypot(b.x - p.x, b.z - p.z)
  }
  const course = { name, pts, n, length, spacing: length / n }
  racingLine(course)
  speedProfile(course, grip)
  return course
}

// Minimum-curvature line: every point relaxes towards the straight between its neighbours,
// clamped inside the road. Coarse passes first so long corners straighten quickly.
function racingLine({ pts, n }) {
  const MARGIN = 1.5 // half a car plus a little
  const o = new Float64Array(n)
  const px = (i) => pts[i].x - pts[i].tz * o[i]
  const pz = (i) => pts[i].z + pts[i].tx * o[i]
  for (const step of [24, 16, 10, 6, 4, 2, 1]) {
    for (let it = 0; it < 260; it++) {
      for (let i = 0; i < n; i++) {
        const a = (i - step + n) % n, b = (i + step) % n, p = pts[i]
        const mx = (px(a) + px(b)) / 2 - px(i), mz = (pz(a) + pz(b)) / 2 - pz(i)
        const push = -mx * p.tz + mz * p.tx
        o[i] = clamp(o[i] + push * 0.5, -(p.left - MARGIN), p.right - MARGIN)
      }
    }
  }
  for (let i = 0; i < n; i++) pts[i].line = o[i]
}

function speedProfile({ pts, n, spacing }, grip) {
  const at = (i) => { const p = pts[(i + n) % n]; return [p.x - p.tz * p.line, p.z + p.tx * p.line] }
  const raw = pts.map((_, i) => {
    const [ax, az] = at(i - 3), [bx, bz] = at(i), [cx, cz] = at(i + 3)
    const a = Math.hypot(bx - ax, bz - az), b = Math.hypot(cx - bx, cz - bz), c = Math.hypot(cx - ax, cz - az)
    const cross = (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
    return (2 * cross) / (a * b * c || 1) // signed: + bends right
  })
  pts.forEach((p, i) => { p.curve = (raw[(i + n - 1) % n] + raw[i] * 2 + raw[(i + 1) % n]) / 4 })
  pts.forEach((p, i) => { p.bend = (pts[(i + 3) % n].slope - pts[(i - 3 + n) % n].slope) / (6 * spacing) }) // vertical curvature
  const TOP = 80 // m/s
  for (const p of pts) {
    const k = Math.abs(p.curve)
    // downforce adds grip with v squared, so solve v^2 k = g*mu*(1 + c v^2)
    // over a crest the car goes light, in a dip it gets pressed down
    const c = 0.00009
    const d = k - grip * (G * c + p.bend)
    p.speed = d > 1e-5 ? Math.min(TOP, Math.sqrt((G * grip) / d)) : TOP
  }
  // two laps each way so the profile closes on itself
  for (let i = 2 * n; i > 0; i--) { // braking zones, less stopping power downhill
    const p = pts[(i - 1) % n], q = pts[i % n]
    const a = G * (grip * 0.72 + p.slope)
    p.speed = Math.min(p.speed, Math.sqrt(q.speed ** 2 + 2 * Math.max(3, a) * spacing))
  }
  for (let i = 0; i < 2 * n; i++) { // acceleration out of corners
    const p = pts[i % n], q = pts[(i + 1) % n]
    const a = Math.min(G * 0.85, 300 / Math.max(10, p.speed)) - G * p.slope - 0.0006 * p.speed ** 2
    q.speed = Math.min(q.speed, Math.sqrt(Math.max(4, p.speed ** 2 + 2 * a * spacing)))
  }
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)

// Where a position sits on the course. With a `hint` (last index) only nearby points are
// searched, so cutting across the infield can never jump a car forward around the lap.
export function locate(course, x, z, hint = -1, out = {}) {
  const { pts, n } = course
  let best = 0, bd = Infinity
  const from = hint < 0 ? 0 : hint - 12, to = hint < 0 ? n : hint + 18
  for (let k = from; k < to; k++) {
    const i = ((k % n) + n) % n, p = pts[i], dx = x - p.x, dz = z - p.z, d = dx * dx + dz * dz
    if (d < bd) { bd = d; best = i }
  }
  const p = pts[best], dx = x - p.x, dz = z - p.z
  const along = dx * p.tx + dz * p.tz
  out.index = best
  out.offset = -dx * p.tz + dz * p.tx
  out.s = (p.s + along + course.length) % course.length
  out.dist = Math.sqrt(bd)
  out.over = Math.max(0, out.offset > 0 ? out.offset - p.right : -out.offset - p.left) // metres past the edge
  return out
}

// Interpolated point `s` metres round the lap.
export function sample(course, s, out = {}) {
  const { pts, n, spacing, length } = course
  const f = ((((s % length) + length) % length) / spacing)
  const i = Math.floor(f) % n, t = f - Math.floor(f), a = pts[i], b = pts[(i + 1) % n]
  for (const k of ['x', 'y', 'z', 'tx', 'tz', 'left', 'right', 'line', 'speed', 'curve', 'slope']) out[k] = a[k] + (b[k] - a[k]) * t
  const l = Math.hypot(out.tx, out.tz) || 1
  out.tx /= l
  out.tz /= l
  out.heading = Math.atan2(out.tx, out.tz)
  return out
}

// Starting grid. Slot 0 is pole. Spacing matches the boxes painted on Laguna's front straight.
export function gridSlot(course, slot) {
  const p = sample(course, course.length - 11.8 - slot * 4.5)
  const o = slot % 2 === 0 ? -3.1 : 3.1
  return { x: p.x - p.tz * o, y: p.y, z: p.z + p.tx * o, heading: p.heading }
}
