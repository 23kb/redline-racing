// Bakes laguna.glb into the two things the game drives on:
//   public/models/laguna-collider.bin  collision mesh, cut from the VISIBLE ground + walls, in metres
//   src/game/courseData.js             measured centreline: x, y, z, road half-width left / right
//
// Run from a folder that has the decoder installed (dev-only, not a game dependency):
//   npm i @gltf-transform/core @gltf-transform/extensions draco3dgltf
//   node <repo>/tools/bake-track.mjs <repo>
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const req = createRequire(join(process.cwd(), 'x.js'))
const { NodeIO } = await import(pathToFileURL(req.resolve('@gltf-transform/core')))
const { ALL_EXTENSIONS } = await import(pathToFileURL(req.resolve('@gltf-transform/extensions')))
const draco3d = req('draco3dgltf')

const REPO = process.argv[2]
const SCALE = 0.82 // GLB units -> metres. Gives a ~3.6 km lap, the real length of Laguna Seca.
const ROAD = 19
const GROUND = [14, 15, 16, 18, 19, 20, 17] // terrain, sand, road, kerbs + concrete walls, tyre stacks

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() })
const doc = await io.read(join(REPO, 'public/models/laguna.glb'))
const prims = doc.getRoot().listNodes().find((n) => n.getName() === 'mesh').getMesh().listPrimitives()
const K = 100 * SCALE // the mesh node carries its own scale of 100

// ---- collider: weld by position, drop degenerate triangles ----
// surface ids: 0 terrain, 1 sand, 2 road, 3 kerb / pit tarmac / concrete, 4 tyre stacks
const SURF = { 14: 0, 15: 0, 16: 0, 18: 1, 19: 2, 20: 3, 17: 4 }
const verts = [], idx = [], surf = [], seen = new Map()
const tris = [] // for probing: ax..cz, material index
for (const mi of GROUND) {
  const pos = prims[mi].getAttribute('POSITION').getArray(), ix = prims[mi].getIndices().getArray()
  const id = (k) => {
    const p = [pos[k * 3] * K, pos[k * 3 + 1] * K, pos[k * 3 + 2] * K]
    const key = p.map((v) => Math.round(v * 200)).join()
    if (!seen.has(key)) { seen.set(key, verts.length / 3); verts.push(...p) }
    return seen.get(key)
  }
  for (let i = 0; i < ix.length; i += 3) {
    const [a, b, c] = [id(ix[i]), id(ix[i + 1]), id(ix[i + 2])]
    if (a === b || b === c || a === c) continue
    idx.push(a, b, c)
    surf.push(SURF[mi])
    tris.push([...verts.slice(a * 3, a * 3 + 3), ...verts.slice(b * 3, b * 3 + 3), ...verts.slice(c * 3, c * 3 + 3), mi])
  }
}
const head = new Uint32Array([verts.length / 3, idx.length])
writeFileSync(join(REPO, 'public/models/laguna-collider.bin'),
  Buffer.concat([head, new Float32Array(verts), new Uint32Array(idx), new Uint8Array(surf)].map((a) => Buffer.from(a.buffer))))
console.log('collider', verts.length / 3, 'verts', idx.length / 3, 'tris')

// ---- XZ probe ----
const CELL = 8, grid = new Map()
tris.forEach((t, i) => {
  const xs = [t[0], t[3], t[6]], zs = [t[2], t[5], t[8]]
  for (let x = Math.floor(Math.min(...xs) / CELL); x <= Math.floor(Math.max(...xs) / CELL); x++)
    for (let z = Math.floor(Math.min(...zs) / CELL); z <= Math.floor(Math.max(...zs) / CELL); z++) {
      const k = x + ',' + z
      if (!grid.has(k)) grid.set(k, [])
      grid.get(k).push(i)
    }
})
export function probe(x, z, mat) {
  let best = null
  for (const i of grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) || []) {
    const t = tris[i]
    if (mat != null && t[9] !== mat) continue
    const d = (t[5] - t[8]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[2] - t[8])
    if (Math.abs(d) < 1e-7) continue
    const u = ((t[5] - t[8]) * (x - t[6]) + (t[6] - t[3]) * (z - t[8])) / d
    const v = ((t[8] - t[2]) * (x - t[6]) + (t[0] - t[6]) * (z - t[8])) / d
    if (u < -1e-5 || v < -1e-5 || u + v > 1.00001) continue
    const y = u * t[1] + v * t[4] + (1 - u - v) * t[7]
    if (!best || y > best.y) best = { y, m: t[9] }
  }
  return best
}

// ---- centreline: start from the driven lap, then walk it to the true middle of the tarmac ----
const src = readFileSync(join(REPO, 'tools/driven-line.json'), 'utf8')
let line = JSON.parse(src).map(([x, z]) => [x * 2, z * 2]) // recorded at the old 0.41 scale
const N = 900
const resample = (p, n) => {
  const s = [0]
  for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; s.push(s[i] + Math.hypot(q[0] - p[i][0], q[1] - p[i][1])) }
  const out = []
  for (let i = 0, j = 0; i < n; i++) {
    const d = (i / n) * s[p.length]
    while (s[j + 1] < d) j++
    const f = (d - s[j]) / (s[j + 1] - s[j] || 1), a = p[j], b = p[(j + 1) % p.length]
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f])
  }
  return out
}
const smooth = (p, w) => p.map((c, i) => {
  let x = 0, z = 0, s = 0
  for (let k = -w; k <= w; k++) { const q = p[(i + k + p.length) % p.length], g = w + 1 - Math.abs(k); x += q[0] * g; z += q[1] * g; s += g }
  return [x / s, z / s]
})
const tangent = (p, i) => {
  const a = p[(i + 2) % p.length], b = p[(i - 2 + p.length) % p.length], l = Math.hypot(a[0] - b[0], a[1] - b[1])
  return [(a[0] - b[0]) / l, (a[1] - b[1]) / l]
}
line = smooth(resample(line, N), 3)
let w = []
for (let pass = 0; pass < 14; pass++) {
  w = line.map((p, i) => {
    const [tx, tz] = tangent(line, i), at = (o) => probe(p[0] - tz * o, p[1] + tx * o)?.m === ROAD
    let c = null
    for (let o = 0; o <= 10 && c === null; o += 0.25) c = at(o) ? o : at(-o) ? -o : null
    if (c === null) return null
    let hi = c, lo = c
    while (at(hi + 0.1) && hi - c < 9) hi += 0.1
    while (at(lo - 0.1) && c - lo < 9) lo -= 0.1
    return [lo, hi]
  })
  const moved = line.map((p, i) => {
    if (!w[i]) return p
    const [tx, tz] = tangent(line, i), m = (w[i][0] + w[i][1]) / 2
    return [p[0] - tz * m * 0.7, p[1] + tx * m * 0.7]
  })
  line = resample(smooth(moved, 2), N)
}
const missing = w.filter((v) => !v).length
const out = line.map((p, i) => {
  const [tx, tz] = tangent(line, i), at = (o) => probe(p[0] - tz * o, p[1] + tx * o, ROAD)
  let hi = 0, lo = 0
  while (at(hi + 0.1) && hi < 9) hi += 0.1
  while (at(lo - 0.1) && lo > -9) lo -= 0.1
  return [p[0], at(0)?.y ?? probe(p[0], p[1])?.y ?? NaN, p[1], hi, -lo]
})
// widths: median filter, so a pit entry or a mesh nick doesn't make a one-point bulge
const med = (k) => out.map((_, i) => [-3, -2, -1, 0, 1, 2, 3].map((d) => out[(i + d + N) % N][k]).sort((a, b) => a - b)[3])
const R = med(3), L = med(4)
out.forEach((p, i) => { p[3] = R[i]; p[4] = L[i] })
// The recorded lap ran the circuit backwards. Flip it to the real (anticlockwise) direction, the way
// the painted grid boxes face, and start the lap at the painted start/finish line.
const LINE = 347
out.splice(0, N, ...out.map((_, i) => { const p = out[(LINE - i + N) % N]; return [p[0], p[1], p[2], p[4], p[3]] }))
let len = 0
out.forEach((p, i) => { const q = out[(i + 1) % N]; len += Math.hypot(q[0] - p[0], q[2] - p[2]) })
const all = out.map((p) => p[3] + p[4])
console.log('start', out[0], 'then', out[1])
console.log('lap', len.toFixed(0), 'm | width min', Math.min(...all).toFixed(1), 'avg', (all.reduce((a, b) => a + b) / N).toFixed(1), 'max', Math.max(...all).toFixed(1), '| missing', missing, '| NaN y', out.filter((p) => !(p[1] === p[1])).length,
  '| climb', (Math.max(...out.map((p) => p[1])) - Math.min(...out.map((p) => p[1]))).toFixed(1))
writeFileSync(join(REPO, 'src/game/courseData.js'),
  `// Generated by tools/bake-track.mjs. Don't edit by hand.\n// Laguna Seca centreline in driving order: [x, y, z, half-width to +side, half-width to -side] in metres.\n// +side is (-tz, tx) from the tangent, which is the driver's RIGHT.\nexport const LAGUNA = ${JSON.stringify(out.map((p) => p.map((v) => +v.toFixed(2))))}\n`)

// ---- holes: any spot inside the corridor with nothing to stand on? ----
let holes = 0
for (let i = 0; i < N; i++) { const [tx, tz] = tangent(line, i); for (let o = -25; o <= 25; o += 1) if (!probe(line[i][0] - tz * o, line[i][1] + tx * o)) holes++ }
console.log('holes within 25 m of the line:', holes, 'of', N * 51)
