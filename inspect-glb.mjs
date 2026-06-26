import { readFileSync } from 'fs'
const path = process.argv[2]
const b = readFileSync(path)
let o = 12
const len = b.readUInt32LE(o); o += 8
const j = JSON.parse(b.slice(o, o + len).toString('utf8'))
console.log('=== ' + path.split(/[\\/]/).pop() + ' ===')
console.log('bytes:', (b.length / 1e6).toFixed(2) + 'MB')
console.log('nodes:', (j.nodes || []).length, '| meshes:', (j.meshes || []).length, '| materials:', (j.materials || []).length, '| textures:', (j.textures || []).length)
console.log('extensions:', JSON.stringify(j.extensionsUsed || []))
console.log('mesh names:', (j.meshes || []).map((m) => m.name).filter(Boolean).slice(0, 25).join(', '))
console.log('node names:', (j.nodes || []).map((n) => n.name).filter(Boolean).slice(0, 30).join(', '))
let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]
for (const a of (j.accessors || [])) {
  if (a.type === 'VEC3' && a.min && a.max && a.min.length === 3) {
    for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], a.min[k]); mx[k] = Math.max(mx[k], a.max[k]) }
  }
}
console.log('rough size (local):', (mx[0] - mn[0]).toFixed(1), 'x', (mx[1] - mn[1]).toFixed(1), 'h', (mx[2] - mn[2]).toFixed(1))
let tris = 0
for (const m of (j.meshes || [])) for (const p of (m.primitives || [])) { if (p.indices != null && j.accessors[p.indices]) tris += j.accessors[p.indices].count / 3 }
console.log('~triangles:', Math.round(tris).toLocaleString())
