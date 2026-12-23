// Reads public/models/laguna-collider.bin (see tools/bake-track.mjs).
export function parseCollider(buf) {
  const [nv, ni] = new Uint32Array(buf, 0, 2)
  let o = 8
  const verts = new Float32Array(buf, o, nv * 3)
  const indices = new Uint32Array(buf, (o += nv * 12), ni)
  const surface = new Uint8Array(buf, (o += ni * 4), ni / 3)
  return { verts, indices, surface }
}
// Rapier reports back-face hits as id + triangle count
export const surfaceLookup = (surface) => (hit) => surface[(hit.featureId ?? 0) % surface.length]
