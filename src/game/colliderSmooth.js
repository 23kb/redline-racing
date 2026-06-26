// GROUND-ONLY, VERTICAL Laplacian smoothing of the COLLIDER geometry (visual mesh untouched).
//
// The bundled 22k-tri Laguna collision sheet has high-frequency height noise that the car
// catches on ("twitch / losing control"). A naive full-XYZ smooth deformed the road: the
// collider welds road + walls + terrain into one mesh, so averaging pulled the driving surface
// toward the walls → the car floated and road↔dirt edges warped. This version is safe:
//   • classify each triangle by its normal: near-horizontal = ground, steep = wall/kerb face;
//   • only adjust the HEIGHT (Y) of vertices that belong PURELY to ground triangles;
//   • vertices touching any steep face (road↔wall edges, kerb lips) are frozen → no warping;
//   • X/Z are never moved → the track can't float or shift sideways.
// Operates on a THREE.BufferGeometry (up-axis = Y) and returns a smoothed clone; indices kept.
export const GROUND_DOT = 0.6 // |normal.y| above this = a drivable ground/banking face (not a wall)

export function smoothColliderGeometry(geom, iterations, lambda) {
  if (!geom?.attributes?.position || iterations <= 0 || lambda <= 0) return geom
  const src = geom.attributes.position
  const n = src.count
  const idx = geom.index ? geom.index.array : null
  const triLen = idx ? idx.length : n
  const at = (k) => (idx ? idx[k] : k)

  // weld exact-equal positions -> unique vertex ids (recovers shared-edge topology)
  const keyToU = new Map()
  const origToU = new Int32Array(n)
  const ux = [], uy = [], uz = []
  for (let i = 0; i < n; i++) {
    const x = src.getX(i), y = src.getY(i), z = src.getZ(i)
    const key = x + '_' + y + '_' + z
    let u = keyToU.get(key)
    if (u === undefined) { u = ux.length; keyToU.set(key, u); ux.push(x); uy.push(y); uz.push(z) }
    origToU[i] = u
  }
  const uCount = ux.length

  // classify triangles; build ground adjacency + freeze verts touching steep faces
  const nbr = Array.from({ length: uCount }, () => new Set())
  const onGround = new Uint8Array(uCount)
  const frozen = new Uint8Array(uCount) // touches a wall/steep face -> never moved
  for (let k = 0; k < triLen; k += 3) {
    const a = origToU[at(k)], b = origToU[at(k + 1)], c = origToU[at(k + 2)]
    const ex1 = ux[b] - ux[a], ey1 = uy[b] - uy[a], ez1 = uz[b] - uz[a]
    const ex2 = ux[c] - ux[a], ey2 = uy[c] - uy[a], ez2 = uz[c] - uz[a]
    const nx = ey1 * ez2 - ez1 * ey2, ny = ez1 * ex2 - ex1 * ez2, nz = ex1 * ey2 - ey1 * ex2
    const len = Math.hypot(nx, ny, nz) || 1
    if (Math.abs(ny) / len >= GROUND_DOT) {
      onGround[a] = onGround[b] = onGround[c] = 1
      nbr[a].add(b); nbr[a].add(c); nbr[b].add(a); nbr[b].add(c); nbr[c].add(a); nbr[c].add(b)
    } else {
      frozen[a] = frozen[b] = frozen[c] = 1
    }
  }

  // smooth ONLY height, ONLY for pure-ground verts (frozen verts still anchor the average)
  let py = Float64Array.from(uy)
  for (let it = 0; it < iterations; it++) {
    const ny2 = Float64Array.from(py)
    for (let u = 0; u < uCount; u++) {
      if (!onGround[u] || frozen[u] || nbr[u].size === 0) continue
      let sy = 0
      nbr[u].forEach((w) => { sy += py[w] })
      ny2[u] = py[u] + lambda * (sy / nbr[u].size - py[u])
    }
    py = ny2
  }

  const out = geom.clone()
  const dst = out.attributes.position
  for (let i = 0; i < n; i++) dst.setY(i, py[origToU[i]]) // X/Z unchanged
  dst.needsUpdate = true
  return out
}
