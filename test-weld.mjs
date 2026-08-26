// Headless verification of weldColliderGeometry — the road+barrier single-trimesh weld.
// Guards against the wasm "unreachable" crash class: undersized index buffers (typed-array
// overflow is SILENT in JS), index-out-of-bounds, and NaN vertices. Run: node test-weld.mjs
import * as THREE from 'three'
import { weldColliderGeometry } from './src/game/colliderSmooth.js'

let failed = 0
function check(name, cond, detail = '') {
  if (!cond) failed++
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`)
}

// road: indexed quad — 4 verts, 2 tris = 6 indices (index count > vertex count: the exact
// shape that broke the first welded build, where the buffer was sized by vertex count)
const road = new THREE.BufferGeometry()
road.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 10, 0, 0, 10, 0, 10, 0, 0, 10], 3))
road.setIndex([0, 1, 2, 0, 2, 3])

// barrier: non-indexed triangle — 3 verts, 3 indices
const barrier = new THREE.BufferGeometry()
barrier.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 0, 1, 1, 0, 0, 1, 1], 3))

const M = new THREE.Matrix4().compose(
  new THREE.Vector3(5, 0, -3),
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2),
  new THREE.Vector3(0.41, 0.41, 0.41),
)

const r = weldColliderGeometry(
  [{ geom: road, yOffset: -0.2 }, { geom: barrier, yOffset: 0 }],
  M,
)

check('returns a payload', !!r)
const nv = 4 + 3
const ni = 6 + 3
check('vertex buffer sized 7*3', r.verts.length === nv * 3, `${r.verts.length}`)
check('index buffer sized 9 (3/tri, NOT vert count)', r.indices.length === ni, `${r.indices.length}`)
check('all indices < vertex count', Math.max(...r.indices) < nv, `max ${Math.max(...r.indices)}`)
check('barrier verts offset by road base (base=4)', r.indices[6] === 4 && r.indices[7] === 5 && r.indices[8] === 6,
  `[${r.indices[6]},${r.indices[7]},${r.indices[8]}]`)
check('road yOffset applied, barrier not',
  Math.abs(r.verts[1] - (-0.2)) < 1e-6 && Math.abs(r.verts[13] - 0.41) < 1e-6,
  `roadY=${r.verts[1].toFixed(3)} barrierTopY=${r.verts[13].toFixed(3)}`)
check('matrix transform applied (scale 0.41 + translate)', Math.abs(r.verts[0] - 5) < 1e-6 && Math.abs(r.verts[2] - (-3)) < 1e-6)
check('no NaN', r.verts.every(Number.isFinite))

// NaN input must be rejected (Rapier wasm traps on NaN)
const bad = new THREE.BufferGeometry()
bad.setAttribute('position', new THREE.Float32BufferAttribute([0, NaN, 0, 1, 0, 0, 0, 0, 1], 3))
const rb = weldColliderGeometry([{ geom: bad, yOffset: 0 }], new THREE.Matrix4())
check('NaN geometry rejected (returns null)', rb === null)

// empty input
check('empty parts -> null', weldColliderGeometry([], new THREE.Matrix4()) === null)

console.log(failed === 0 ? '\nALL PASS ✅' : `\n${failed} FAILURES ❌`)
process.exit(failed === 0 ? 0 : 1)
