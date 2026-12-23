import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { race } from './session'
import { ROAD, KERB } from './vehicle'

const MAX = 2400 // quads; the oldest are recycled
const HALF = 0.13

// Rubber laid down wherever a tyre is sliding on tarmac.
export function SkidMarks() {
  const { mesh, pos, alpha, state } = useMemo(() => {
    const pos = new THREE.BufferAttribute(new Float32Array(MAX * 12), 3)
    const alpha = new THREE.BufferAttribute(new Float32Array(MAX * 4), 1)
    const idx = new Uint32Array(MAX * 6)
    for (let i = 0; i < MAX; i++) idx.set([0, 1, 2, 2, 1, 3].map((v) => v + i * 4), i * 6)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', pos).setAttribute('alpha', alpha).setIndex(new THREE.BufferAttribute(idx, 1))
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide,
      vertexShader: 'attribute float alpha; varying float a; void main(){ a = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(0.012, 0.012, 0.014, a); }',
    })
    const mesh = new THREE.Mesh(g, m)
    mesh.frustumCulled = false
    return { mesh, pos, alpha, state: { cursor: 0, last: new Map() } }
  }, [])

  useFrame(() => {
    let dirty = false
    for (const car of race.cars) {
      const { wheels } = car.veh
      for (let i = 0; i < 4; i++) {
        const w = wheels[i], key = car.id * 4 + i
        const on = w.contact && (w.surface === ROAD || w.surface === KERB) && w.slip > 0.18 && !car.veh.hold
        const prev = state.last.get(key)
        if (!on) {
          if (prev) { // fade the end out instead of stopping dead
            if (prev.quad >= 0) { alpha.array.fill(0, prev.quad * 4 + 2, prev.quad * 4 + 4); dirty = true }
            state.last.delete(key)
          }
          continue
        }
        const c = [w.x + w.nx * 0.02, w.y + w.ny * 0.02, w.z + w.nz * 0.02]
        if (!prev) { state.last.set(key, { c, edge: null, a: 0, quad: -1 }); continue }
        const dx = c[0] - prev.c[0], dz = c[2] - prev.c[2], d = Math.hypot(dx, dz)
        if (d < 0.25) continue
        if (d > 6) { state.last.delete(key); continue } // teleported
        const sx = (-dz / d) * HALF, sz = (dx / d) * HALF
        const edge = [c[0] + sx, c[1], c[2] + sz, c[0] - sx, c[1], c[2] - sz]
        const from = prev.edge || [prev.c[0] + sx, prev.c[1], prev.c[2] + sz, prev.c[0] - sx, prev.c[1], prev.c[2] - sz]
        const a = Math.min(0.42, prev.a + 0.07, w.slip * 0.6)
        pos.array.set([...from, ...edge], state.cursor * 12)
        alpha.array.set([prev.a, prev.a, a, a], state.cursor * 4)
        state.last.set(key, { c, edge, a, quad: state.cursor })
        state.cursor = (state.cursor + 1) % MAX
        dirty = true
      }
    }
    if (dirty) { pos.needsUpdate = true; alpha.needsUpdate = true }
  })
  return <primitive object={mesh} />
}
