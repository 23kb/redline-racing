// Unit test for colliderSmooth: ground height gets flattened, walls + X/Z untouched, no NaN.
import { smoothColliderGeometry } from './src/game/colliderSmooth.js'

// Minimal THREE.BufferGeometry stand-in implementing only what the function uses.
function makeGeom(positions, indices) {
  const pos = Float32Array.from(positions)
  const attr = {
    count: pos.length / 3,
    getX: (i) => pos[i * 3], getY: (i) => pos[i * 3 + 1], getZ: (i) => pos[i * 3 + 2],
    setY: (i, v) => { pos[i * 3 + 1] = v },
    needsUpdate: false,
    _pos: pos,
  }
  const geom = {
    attributes: { position: attr },
    index: indices ? { array: Uint32Array.from(indices) } : null,
    clone() {
      const g = makeGeom(Array.from(pos), indices)
      return g
    },
  }
  return geom
}

// Build a 5x5 ground grid on the XZ plane at y≈0 with vertical noise, plus a vertical wall on one edge.
const verts = []
const N = 5, STEP = 2
const gridIndex = (r, c) => r * N + c
for (let r = 0; r < N; r++) {
  for (let c = 0; c < N; c++) {
    const noise = ((r * 7 + c * 13) % 5 - 2) * 0.4 // ±0.8 jagged
    verts.push(c * STEP, noise, r * STEP)
  }
}
// wall verts: raise a vertical quad off the last column (high Y) -> steep faces
const wallBase = verts.length / 3
verts.push(0, 0, 0)        // shares-ish; give them distinct positions
verts.push(0, 10, 0)
verts.push(0, 10, 2)
verts.push(0, 0, 2)

const idx = []
for (let r = 0; r < N - 1; r++) {
  for (let c = 0; c < N - 1; c++) {
    const a = gridIndex(r, c), b = gridIndex(r, c + 1), d = gridIndex(r + 1, c), e = gridIndex(r + 1, c + 1)
    idx.push(a, b, d, b, e, d) // two ground triangles
  }
}
// wall triangles (vertical)
idx.push(wallBase, wallBase + 1, wallBase + 2, wallBase, wallBase + 2, wallBase + 3)

const geom = makeGeom(verts, idx)
const before = Array.from(geom.attributes.position._pos)
const out = smoothColliderGeometry(geom, 4, 0.5)
const after = out.attributes.position._pos

let fail = 0
const get = (arr, i) => ({ x: arr[i * 3], y: arr[i * 3 + 1], z: arr[i * 3 + 2] })

// 1) no NaN
for (let i = 0; i < after.length; i++) if (!Number.isFinite(after[i])) { console.log('FAIL NaN at', i); fail++ }

// 2) X and Z never change anywhere
for (let i = 0; i < before.length / 3; i++) {
  if (before[i * 3] !== after[i * 3] || before[i * 3 + 2] !== after[i * 3 + 2]) { console.log('FAIL X/Z moved at vert', i); fail++ }
}

// 3) wall verts (the tall ones, y=10) unchanged in Y (frozen)
for (let i = wallBase; i < wallBase + 4; i++) {
  if (before[i * 3 + 1] !== after[i * 3 + 1]) { console.log('FAIL wall Y moved at', i, before[i*3+1], '->', after[i*3+1]); fail++ }
}

// 4) interior ground roughness reduced: sum of |neighbour height diff| should drop
function roughness(arr) {
  let s = 0
  for (let r = 0; r < N; r++) for (let c = 0; c < N - 1; c++) s += Math.abs(get(arr, gridIndex(r, c)).y - get(arr, gridIndex(r, c + 1)).y)
  return s
}
const rb = roughness(before), ra = roughness(after)
if (ra >= rb) { console.log('FAIL roughness not reduced:', rb.toFixed(2), '->', ra.toFixed(2)); fail++ }

console.log(`ground roughness ${rb.toFixed(2)} -> ${ra.toFixed(2)} (${((1 - ra / rb) * 100).toFixed(0)}% flatter)`)
console.log(fail === 0 ? 'ALL CHECKS PASS ✅' : `${fail} CHECK(S) FAILED ❌`)
process.exit(fail === 0 ? 0 : 1)
