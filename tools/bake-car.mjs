// Makes two light versions of a full-detail car.glb: one for the player, one for the AI field.
//   cd <folder with @gltf-transform/core extensions functions, draco3dgltf, meshoptimizer>
//   node <repo>/tools/bake-car.mjs <full car.glb> <out folder>
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
const req = createRequire(join(process.cwd(), 'x.js'))
const load = (n) => import(pathToFileURL(req.resolve(n)))
const { NodeIO } = await load('@gltf-transform/core')
const { ALL_EXTENSIONS } = await load('@gltf-transform/extensions')
const { dedup, join: joinPrims, prune, draco } = await load('@gltf-transform/functions')
const { MeshoptSimplifier } = await load('meshoptimizer')
await MeshoptSimplifier.ready
const draco3d = req('draco3dgltf')
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco3d.createDecoderModule(), 'draco3d.encoder': await draco3d.createEncoderModule(),
})
const [, , src, out] = process.argv
const prims = (d) => d.getRoot().listMeshes().flatMap((m) => m.listPrimitives())
const tris = (d) => prims(d).reduce((a, p) => a + p.getIndices().getCount() / 3, 0)
const CREASE = Math.cos((38 * Math.PI) / 180)

// The source has split normals on every edge, which blocks simplification. So: weld by position,
// simplify to an absolute error in metres, then rebuild normals with a crease angle.
function reduce(doc, prim, error) {
  const P = prim.getAttribute('POSITION').getArray(), I = prim.getIndices().getArray()
  const map = new Map(), pos = [], idx = []
  for (const k of I) {
    const key = [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]].map((v) => Math.round(v * 5000)).join()
    if (!map.has(key)) { map.set(key, pos.length / 3); pos.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]) }
    idx.push(map.get(key))
  }
  const good = []
  for (let i = 0; i < idx.length; i += 3) if (idx[i] !== idx[i + 1] && idx[i + 1] !== idx[i + 2] && idx[i] !== idx[i + 2]) good.push(idx[i], idx[i + 1], idx[i + 2])
  const [s] = MeshoptSimplifier.simplify(new Uint32Array(good), new Float32Array(pos), 3, 0, error, ['ErrorAbsolute', 'LockBorder'])
  const fn = [], at = new Map()
  for (let f = 0; f < s.length / 3; f++) {
    const [a, b, c] = [s[f * 3] * 3, s[f * 3 + 1] * 3, s[f * 3 + 2] * 3]
    const u = [0, 1, 2].map((k) => pos[b + k] - pos[a + k]), v = [0, 1, 2].map((k) => pos[c + k] - pos[a + k])
    fn.push([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]])
    for (const k of [0, 1, 2]) { const q = s[f * 3 + k]; if (!at.has(q)) at.set(q, []); at.get(q).push(f) }
  }
  const len = fn.map((n) => Math.hypot(...n) || 1e-12)
  const oP = [], oN = [], oI = [], seen = new Map()
  for (let i = 0; i < s.length; i++) {
    const f = Math.floor(i / 3), n = [0, 0, 0]
    for (const g of at.get(s[i])) {
      const dot = (fn[f][0] * fn[g][0] + fn[f][1] * fn[g][1] + fn[f][2] * fn[g][2]) / (len[f] * len[g])
      if (dot > CREASE) for (const k of [0, 1, 2]) n[k] += fn[g][k]
    }
    const l = Math.hypot(...n) || 1, key = s[i] + ':' + n.map((v) => Math.round((v / l) * 60)).join()
    if (!seen.has(key)) { seen.set(key, oP.length / 3); oP.push(...pos.slice(s[i] * 3, s[i] * 3 + 3)); oN.push(n[0] / l, n[1] / l, n[2] / l) }
    oI.push(seen.get(key))
  }
  const buf = doc.getRoot().listBuffers()[0]
  const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf)
  for (const sem of prim.listSemantics()) prim.setAttribute(sem, null)
  prim.setAttribute('POSITION', acc('VEC3', new Float32Array(oP))).setAttribute('NORMAL', acc('VEC3', new Float32Array(oN))).setIndices(acc('SCALAR', new Uint32Array(oI)))
}

for (const [name, error, drop] of [
  ['car', 0.0022, /^nothing$/],
  ['car-ai', 0.0045, /steering|carpet|wipers|nuts|brake$|centre|leds|blue|yellow|trim$/i],
]) {
  const doc = await io.read(src)
  const before = tris(doc)
  for (const n of doc.getRoot().listNodes()) if (drop.test(n.getName())) n.setMesh(null)
  await doc.transform(prune())
  for (const p of new Set(prims(doc))) reduce(doc, p, error)
  await doc.transform(prune(), dedup(), joinPrims(), prune(), draco({ quantizePosition: 13, quantizeNormal: 9 }))
  await io.write(join(out, name + '.glb'), doc)
  console.log(name, before, '->', tris(doc), 'tris,', doc.getRoot().listNodes().filter((n) => n.getMesh()).map((n) => n.getName() + ':' + n.getMesh().listPrimitives()[0].getMaterial()?.getName()).join(' '))
}
