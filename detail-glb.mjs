import { readFileSync } from 'fs'

// Deep glTF inspector: world-space AABBs per named node, spawn nodes, collider vs visual.
// Pure-JSON (no Draco decode) — glTF requires POSITION accessor min/max even when Draco-compressed,
// so we can transform each mesh's local AABB by its node's world matrix to get real world bounds.

const path = process.argv[2]
const b = readFileSync(path)
let o = 12
const len = b.readUInt32LE(o); o += 8
const j = JSON.parse(b.slice(o, o + len).toString('utf8'))

// ---- minimal mat4 (column-major, like gl-matrix) ----
const I = () => [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]
function mul(a, b) {
  const o = new Array(16)
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c*4+r] = a[0*4+r]*b[c*4+0] + a[1*4+r]*b[c*4+1] + a[2*4+r]*b[c*4+2] + a[3*4+r]*b[c*4+3]
  }
  return o
}
function fromTRS(t = [0,0,0], q = [0,0,0,1], s = [1,1,1]) {
  const [x,y,z,w] = q
  const x2=x+x, y2=y+y, z2=z+z
  const xx=x*x2, xy=x*y2, xz=x*z2, yy=y*y2, yz=y*z2, zz=z*z2
  const wx=w*x2, wy=w*y2, wz=w*z2
  const [sx,sy,sz] = s
  return [
    (1-(yy+zz))*sx, (xy+wz)*sx, (xz-wy)*sx, 0,
    (xy-wz)*sy, (1-(xx+zz))*sy, (yz+wx)*sy, 0,
    (xz+wy)*sz, (yz-wx)*sz, (1-(xx+yy))*sz, 0,
    t[0], t[1], t[2], 1,
  ]
}
function nodeLocal(n) {
  if (n.matrix) return n.matrix.slice()
  return fromTRS(n.translation, n.rotation, n.scale)
}
function xform(m, p) {
  return [
    m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12],
    m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13],
    m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14],
  ]
}

const nodes = j.nodes || []
const world = new Array(nodes.length)
const scene = (j.scenes || [{}])[j.scene || 0]
function walk(idx, parent) {
  const n = nodes[idx]
  const w = mul(parent, nodeLocal(n))
  world[idx] = w
  for (const c of (n.children || [])) walk(c, w)
}
for (const r of (scene.nodes || [])) walk(r, I())

function meshAABB(meshIdx) {
  const m = j.meshes[meshIdx]
  let mn = [1e30,1e30,1e30], mx = [-1e30,-1e30,-1e30]
  for (const p of (m.primitives || [])) {
    const a = j.accessors[p.attributes.POSITION]
    if (!a || !a.min) continue
    for (let k=0;k<3;k++){ mn[k]=Math.min(mn[k],a.min[k]); mx[k]=Math.max(mx[k],a.max[k]) }
  }
  return { mn, mx }
}
function worldAABB(m, local) {
  let mn=[1e30,1e30,1e30], mx=[-1e30,-1e30,-1e30]
  for (let i=0;i<8;i++){
    const c=[ i&1?local.mx[0]:local.mn[0], i&2?local.mx[1]:local.mn[1], i&4?local.mx[2]:local.mn[2] ]
    const w=xform(m,c)
    for(let k=0;k<3;k++){ mn[k]=Math.min(mn[k],w[k]); mx[k]=Math.max(mx[k],w[k]) }
  }
  return { mn, mx }
}
const f = (v) => v.map((x)=>x.toFixed(2)).join(', ')

console.log('=== ' + path.split(/[\\/]/).pop() + ' ===')
let allMn=[1e30,1e30,1e30], allMx=[-1e30,-1e30,-1e30]
for (let i=0;i<nodes.length;i++){
  const n = nodes[i]
  const w = world[i]
  const pos = [w[12],w[13],w[14]]
  if (n.mesh != null) {
    const wa = worldAABB(w, meshAABB(n.mesh))
    const size = [wa.mx[0]-wa.mn[0], wa.mx[1]-wa.mn[1], wa.mx[2]-wa.mn[2]]
    console.log(`\n[mesh node] "${n.name||i}" (mesh="${j.meshes[n.mesh].name||n.mesh}")`)
    console.log(`   world pos:  ${f(pos)}`)
    console.log(`   world size: ${f(size)}  (X×Y×Z)`)
    console.log(`   world AABB: min ${f(wa.mn)}  max ${f(wa.mx)}`)
    for(let k=0;k<3;k++){ allMn[k]=Math.min(allMn[k],wa.mn[k]); allMx[k]=Math.max(allMx[k],wa.mx[k]) }
  } else if (/avatar|spawn|start|camera-position|camera-target|phy-/.test(n.name||'')) {
    console.log(`\n[marker]    "${n.name}"  world pos: ${f(pos)}`)
  }
}
console.log('\n--- overall visual world AABB ---')
console.log('min', f(allMn), ' max', f(allMx))
console.log('size', f([allMx[0]-allMn[0], allMx[1]-allMn[1], allMx[2]-allMn[2]]), '(X×Y×Z)')
