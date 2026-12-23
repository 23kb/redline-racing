import { useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import { useLoader } from '@react-three/fiber'
import { RigidBody, TrimeshCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { parseCollider, surfaceLookup } from './trackCollider'
import { course, session } from './session'

const SCALE = 0.82 // GLB units -> metres; must match tools/bake-track.mjs
const FIX_INTERNAL_EDGES = 144 // Rapier flag: the car doesn't catch on seams between triangles
const FENCES = ['ALPHA', 'Material__2583'] // chain-link, railings, far trees: cut out, not blended
const GROUND = ['Material__2568', 'Material__2569', 'Material__2567', 'Material__2573', 'Material__2941', 'Material__2579']

// The real Laguna Seca. What you see is the GLB; what you drive on is a collider baked from
// the very same triangles, so the car can't float above the road or drop through it.
export function LagunaTrack() {
  const { scene } = useGLTF('/models/laguna.glb', '/draco/')
  const buf = useLoader(THREE.FileLoader, '/models/laguna-collider.bin', (l) => l.setResponseType('arraybuffer'))
  const track = useMemo(() => {
    const t = parseCollider(buf)
    session.surfaceOf = surfaceLookup(t.surface)
    return t
  }, [buf])

  const model = useMemo(() => {
    const m = scene.clone(true)
    const noise = noiseTexture()
    m.traverse((o) => {
      if (o.name.startsWith('phy-body')) o.visible = false
      if (!o.isMesh) return
      const mat = (o.material = o.material.clone())
      const ground = GROUND.includes(mat.name)
      o.receiveShadow = true
      o.castShadow = !ground || mat.name === 'Material__2579' // concrete walls live in 2579
      mat.roughness = 0.93
      mat.envMapIntensity = 0.7
      for (const t of [mat.map, mat.normalMap]) if (t) t.anisotropy = 8
      if (FENCES.includes(mat.name)) {
        mat.transparent = false
        mat.alphaTest = 0.4
        o.castShadow = false
      }
      if (ground) {
        mat.normalScale?.set(0.45, 0.45) // at full strength the asphalt looks like carpet
        addDetail(mat, noise)
      }
    })
    return m
  }, [scene])

  return (
    <>
      <primitive object={model} scale={SCALE} />
      <StartLine />
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider args={[track.verts, track.indices, FIX_INTERNAL_EDGES]} friction={0.2} restitution={0.15} />
      </RigidBody>
    </>
  )
}

// The model's painted line sits in the same plane as the road and flickers into shards,
// so a chequered strip goes over it.
function StartLine() {
  const { tex, pos, rot, width } = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 64; c.height = 8
    const x = c.getContext('2d')
    for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) {
      x.fillStyle = (i + j) % 2 ? '#e4e4e0' : '#17181a'
      x.fillRect(i * 2, j * 2, 2, 2)
    }
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.magFilter = THREE.NearestFilter
    tex.anisotropy = 8
    const { pts, n, spacing } = course, p = pts[0], side = (p.right - p.left) / 2
    const pitch = Math.atan2(pts[1].y - pts[n - 1].y, spacing * 2)
    return {
      tex, width: p.right + p.left,
      pos: [p.x + p.tx * 0.6 - p.tz * side, p.y + 0.012, p.z + p.tz * 0.6 + p.tx * side],
      rot: new THREE.Euler(-Math.PI / 2 - pitch, Math.atan2(p.tx, p.tz) + Math.PI, 0, 'YXZ'),
    }
  }, [])
  return (
    <mesh position={pos} rotation={rot} receiveShadow>
      <planeGeometry args={[width, 1.4]} />
      <meshStandardMaterial map={tex} roughness={0.85} polygonOffset polygonOffsetFactor={-3} polygonOffsetUnits={-3} />
    </mesh>
  )
}

// Ground textures are stretched over hundreds of metres and go to mush up close. Multiply in
// two scales of grain by world position, fading with distance. This is also what makes the
// road rush past at speed.
function addDetail(mat, noise) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = { value: noise }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGround;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGround;\nuniform sampler2D uNoise;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float gd = length(vGround - cameraPosition);
        float fine = texture2D(uNoise, vGround.xz * 0.55).r - 0.5;
        float broad = texture2D(uNoise, vGround.xz * 0.045).g - 0.5;
        diffuseColor.rgb *= 1.0 + fine * 0.42 * (1.0 - smoothstep(12.0, 70.0, gd)) + broad * 0.2 * (1.0 - smoothstep(120.0, 420.0, gd));`)
  }
  mat.customProgramCacheKey = () => 'ground-detail'
}

function noiseTexture() {
  const S = 256, d = new Uint8Array(S * S * 4)
  const smooth = new Float32Array(S * S)
  for (const cell of [64, 32, 16, 8]) { // tiling value noise for the broad patches
    const n = S / cell, g = Array.from({ length: n * n }, Math.random)
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const gx = x / cell, gy = y / cell, x0 = Math.floor(gx), y0 = Math.floor(gy)
      const e = (t) => t * t * (3 - 2 * t), fx = e(gx - x0), fy = e(gy - y0)
      const v = (i, j) => g[((y0 + j) % n) * n + ((x0 + i) % n)]
      smooth[y * S + x] += ((v(0, 0) * (1 - fx) + v(1, 0) * fx) * (1 - fy) + (v(0, 1) * (1 - fx) + v(1, 1) * fx) * fy) * (cell / 120)
    }
  }
  for (let i = 0; i < S * S; i++) {
    d[i * 4] = 128 + (Math.random() + Math.random() - 1) * 110
    d[i * 4 + 1] = Math.min(255, smooth[i] * 255)
    d[i * 4 + 3] = 255
  }
  const t = new THREE.DataTexture(d, S, S)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}

useGLTF.preload('/models/laguna.glb', '/draco/')
useLoader.preload(THREE.FileLoader, '/models/laguna-collider.bin', (l) => l.setResponseType('arraybuffer'))
