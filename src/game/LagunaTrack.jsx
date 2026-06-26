import { useEffect, useMemo, useRef } from 'react'
import { useGLTF } from '@react-three/drei'
import { RigidBody, TrimeshCollider } from '@react-three/rapier'
import { useControls, folder } from 'leva'
import * as THREE from 'three'
import { lagunaSpawn, AVATAR_LOCAL } from './lagunaFit'
import { surface, TARMAC_MAT_INDEX } from './surface'
import { useGame } from '../state/store'
import { smoothColliderGeometry } from './colliderSmooth'

const COLLIDER_NODE = 'phy-body-main-trimesh-0kg-collider'
const VISUAL_NODE = 'mesh'
const SPAWN_NODE = 'avatar-here'

// The bundled collision mesh only covers the road surface + tyre stacks — the side barriers/walls
// are visual-only, so the car drove through them. These visual material indices (found via the Leva
// isolateMat scrub: 20 = side barriers/walls) are turned into solid trimesh colliders so the car
// bounces off the real barriers. (17 = tyres already collide via the main mesh.)
const BARRIER_MAT_INDICES = [20]

// Rapier TriMeshFlags.FIX_INTERNAL_EDGES (=144, includes MERGE_DUPLICATE_VERTICES). Merges
// coplanar/internal triangle edges so the car's wheels + chassis stop catching on seams —
// kills the "jerk-jerk-lose-control" you get driving a vehicle on a raw trimesh.
const FIX_INTERNAL_EDGES = 144

// Real Laguna Seca circuit (GLB at public/models/laguna.glb).
// The GLB ships its own collision mesh (phy-body-...-trimesh-0kg-collider) separate from the
// 87.5k-tri visual, so we render the visual and build the Rapier trimesh from the lighter
// 22k-tri collider. Orientation/scale aren't knowable without seeing it, so EVERYTHING is
// Leva-driven — fit it live, then we bake your numbers as defaults.
export function LagunaTrack() {
  const { scene } = useGLTF('/models/laguna.glb', true) // 2nd arg = Draco
  const model = useMemo(() => scene.clone(true), [scene])

  const t = useControls('Laguna Seca', {
    transform: folder({
      scale: { value: 0.41, min: 0.005, max: 0.8, step: 0.001 },
      posX: { value: 0, min: -300, max: 300, step: 0.5 },
      posY: { value: 0, min: -100, max: 100, step: 0.5 },
      posZ: { value: 0, min: -300, max: 300, step: 0.5 },
      rotXDeg: { value: 0, min: -180, max: 180, step: 1 }, // Y-up GLB — no rotation needed
      rotYDeg: { value: 0, min: -180, max: 180, step: 1 },
      rotZDeg: { value: 0, min: -180, max: 180, step: 1 },
    }),
    spawn: folder({
      spawnYawDeg: { value: -122, min: -180, max: 180, step: 1 }, // points the car down the track
      spawnLift: { value: 2.3, min: 0, max: 15, step: 0.1 }, // drop height above the avatar-here marker
      colliderYOffset: { value: -0.2, min: -20, max: 20, step: 0.1 }, // raise/lower the COLLISION surface (road + barriers) to seat the car ON the visual road (fixes "floating")
    }),
    debug: folder({
      showVisual: true,
      showCollider: false, // overlay the collision mesh as wireframe to check road alignment
      isolateMat: { value: -1, min: -1, max: 20, step: 1 }, // -1 = show all; scrub to find a material (e.g. the 5R sign or the tarmac)
      hideMats: { value: '' }, // comma list of material indices to hide for good (e.g. "3" to remove the 5R Tuning billboard)
      // Ground-only, vertical-only collider smoothing (flattens the twitch without floating — see
      // smoothColliderGeometry). Safe to leave on; scrub up if certain spots still jerk.
      smoothIters: { value: 3, min: 0, max: 6, step: 1 }, // height-smoothing passes over ground faces (0 = raw)
      smoothLambda: { value: 0.5, min: 0, max: 1, step: 0.05 }, // per-pass strength
    }),
  })

  // world transform applied to the whole GLB (visual + collider + spawn share it)
  const M = useMemo(() => {
    const q = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(
        THREE.MathUtils.degToRad(t.rotXDeg),
        THREE.MathUtils.degToRad(t.rotYDeg),
        THREE.MathUtils.degToRad(t.rotZDeg),
        'XYZ',
      ),
    )
    return new THREE.Matrix4().compose(
      new THREE.Vector3(t.posX, t.posY, t.posZ),
      q,
      new THREE.Vector3(t.scale, t.scale, t.scale),
    )
  }, [t.scale, t.posX, t.posY, t.posZ, t.rotXDeg, t.rotYDeg, t.rotZDeg])

  // resolve the collider node's mesh + the spawn marker, in the clone's local space,
  // plus an ordered list of the visual materials (for the isolate/hide finder)
  const { colliderGeom, avatarLocal, matNames, meshesByMat, barrierGeoms } = useMemo(() => {
    model.updateMatrixWorld(true)
    const cNode = model.getObjectByName(COLLIDER_NODE)
    let geom = null
    let nodeMatrix = new THREE.Matrix4()
    if (cNode) {
      cNode.visible = false // never draw the collision sheet over the road
      cNode.traverse((o) => {
        if (o.isMesh && !geom) { geom = o.geometry; o.updateWorldMatrix(true, false); nodeMatrix = o.matrixWorld.clone() }
      })
    }
    // bake the collider node's own (GLB-local) matrix into the geometry once, so M is all that's left
    let baked = null
    if (geom?.attributes?.position) {
      baked = geom.clone()
      baked.applyMatrix4(nodeMatrix)
    }
    const aNode = model.getObjectByName(SPAWN_NODE)
    const aLocal = aNode
      ? new THREE.Vector3().setFromMatrixPosition(aNode.matrixWorld)
      : AVATAR_LOCAL.clone()

    // index the visual meshes by material (stable first-encounter order) for the finder
    const names = []
    const byMat = new Map()
    const vNode = model.getObjectByName(VISUAL_NODE) || model
    vNode.traverse((o) => {
      if (!o.isMesh || !o.material) return
      const n = o.material.name || '(unnamed)'
      if (!byMat.has(n)) { byMat.set(n, []); names.push(n) }
      byMat.get(n).push(o)
    })

    // bake the barrier-material meshes into local-space geometry (M applied later) for wall colliders
    const barriers = []
    for (const bi of BARRIER_MAT_INDICES) {
      const bn = names[bi]
      if (!bn) continue
      for (const o of byMat.get(bn) || []) {
        if (!o.geometry?.attributes?.position) continue
        o.updateWorldMatrix(true, false)
        const g = o.geometry.clone()
        g.applyMatrix4(o.matrixWorld)
        barriers.push(g)
      }
    }
    return { colliderGeom: baked, avatarLocal: aLocal, matNames: names, meshesByMat: byMat, barrierGeoms: barriers }
  }, [model])

  // publish the tarmac meshes so Car.jsx can raycast surface grip against them
  useEffect(() => {
    const name = matNames[TARMAC_MAT_INDEX]
    surface.tarmacMeshes = name ? meshesByMat.get(name) || [] : []
    return () => { surface.tarmacMeshes = [] }
  }, [matNames, meshesByMat])

  // isolate/hide visual materials (find the 5R billboard or the tarmac surface)
  useEffect(() => {
    const hide = new Set(
      String(t.hideMats).split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => !Number.isNaN(n)),
    )
    matNames.forEach((n, idx) => {
      const isolated = t.isolateMat >= 0 && t.isolateMat !== idx
      const meshes = meshesByMat.get(n) || []
      meshes.forEach((m) => { m.visible = !isolated && !hide.has(idx) })
    })
  }, [t.isolateMat, t.hideMats, matNames, meshesByMat])

  // smooth the collider once (local space) before it's transformed into the trimesh.
  // keyed only on the geom + smoothing knobs so dragging the track-fit transform doesn't re-smooth.
  const smoothedGeom = useMemo(
    () => smoothColliderGeometry(colliderGeom, t.smoothIters, t.smoothLambda),
    [colliderGeom, t.smoothIters, t.smoothLambda],
  )

  // bake the live transform M into world-space verts + indices for the Rapier trimesh
  const trimesh = useMemo(() => {
    if (!smoothedGeom) return null
    const src = smoothedGeom.attributes.position
    const verts = new Float32Array(src.count * 3)
    const v = new THREE.Vector3()
    for (let i = 0; i < src.count; i++) {
      v.fromBufferAttribute(src, i).applyMatrix4(M)
      verts[i * 3] = v.x; verts[i * 3 + 1] = v.y + t.colliderYOffset; verts[i * 3 + 2] = v.z
    }
    let indices
    if (smoothedGeom.index) {
      indices = new Uint32Array(smoothedGeom.index.array)
    } else {
      indices = new Uint32Array(src.count)
      for (let i = 0; i < src.count; i++) indices[i] = i
    }
    return { verts, indices }
  }, [smoothedGeom, M, t.colliderYOffset])

  // bake each barrier mesh into a world-space trimesh. NOTE: barriers are NOT given colliderYOffset —
  // they come from the VISUAL mesh (already at the true track height). colliderYOffset only lowers the
  // floated ROAD collider down onto the visual road; once seated, the car meets the barriers at their
  // real height and they block it.
  const barrierTrimeshes = useMemo(() => {
    if (!barrierGeoms?.length) return []
    const v = new THREE.Vector3()
    return barrierGeoms.map((g) => {
      const src = g.attributes.position
      const verts = new Float32Array(src.count * 3)
      for (let i = 0; i < src.count; i++) {
        v.fromBufferAttribute(src, i).applyMatrix4(M)
        verts[i * 3] = v.x; verts[i * 3 + 1] = v.y; verts[i * 3 + 2] = v.z
      }
      let indices
      if (g.index) indices = new Uint32Array(g.index.array)
      else { indices = new Uint32Array(src.count); for (let i = 0; i < src.count; i++) indices[i] = i }
      return { verts, indices }
    })
  }, [barrierGeoms, M])

  // resolved car spawn = avatar-here marker through the live transform
  const spawnPos = useMemo(() => avatarLocal.clone().applyMatrix4(M), [avatarLocal, M])

  // push spawn into the shared (non-reactive) fit module the car reads on reset
  useEffect(() => {
    lagunaSpawn.x = spawnPos.x
    lagunaSpawn.y = spawnPos.y + t.spawnLift
    lagunaSpawn.z = spawnPos.z
    lagunaSpawn.yaw = THREE.MathUtils.degToRad(t.spawnYawDeg)
  }, [spawnPos, t.spawnLift, t.spawnYawDeg])

  // once the track is loaded & placed, drop the car onto it (one-time auto-respawn)
  const respawn = useGame((s) => s.respawn)
  const didInit = useRef(false)
  useEffect(() => {
    if (!didInit.current && trimesh) { didInit.current = true; respawn() }
  }, [trimesh, respawn])

  // group props from the live transform (visual)
  const groupProps = {
    position: [t.posX, t.posY, t.posZ],
    rotation: [
      THREE.MathUtils.degToRad(t.rotXDeg),
      THREE.MathUtils.degToRad(t.rotYDeg),
      THREE.MathUtils.degToRad(t.rotZDeg),
    ],
    scale: t.scale,
  }

  return (
    <>
      {t.showVisual && (
        <group {...groupProps}>
          <primitive object={model} />
        </group>
      )}

      {trimesh && (
        <RigidBody type="fixed" colliders={false} friction={1.1}>
          <TrimeshCollider args={[trimesh.verts, trimesh.indices, FIX_INTERNAL_EDGES]} />
        </RigidBody>
      )}

      {/* solid side barriers (material 20) — the car bounces off these now */}
      {barrierTrimeshes.map((tm, i) => (
        <RigidBody key={i} type="fixed" colliders={false} friction={0.5} restitution={0.4}>
          <TrimeshCollider args={[tm.verts, tm.indices, FIX_INTERNAL_EDGES]} />
        </RigidBody>
      ))}

      {t.showCollider && trimesh && (
        <mesh>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[trimesh.verts, 3]} />
            <bufferAttribute attach="index" args={[trimesh.indices, 1]} />
          </bufferGeometry>
          <meshBasicMaterial color="#19d27e" wireframe transparent opacity={0.5} />
        </mesh>
      )}

      {/* barrier colliders in RED when showCollider is on — so we can see if they exist + line up */}
      {t.showCollider && barrierTrimeshes.map((tm, i) => (
        <mesh key={'b' + i}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[tm.verts, 3]} />
            <bufferAttribute attach="index" args={[tm.indices, 1]} />
          </bufferGeometry>
          <meshBasicMaterial color="#ff2e3e" wireframe transparent opacity={0.85} />
        </mesh>
      ))}
    </>
  )
}

useGLTF.preload('/models/laguna.glb', true)
