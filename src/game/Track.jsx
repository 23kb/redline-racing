import { useMemo } from 'react'
import * as THREE from 'three'
import { SAMPLES, SAMPLE_COUNT, HALF_WIDTH, TRACK_WIDTH, startPosition, startYaw } from './trackPath'

const RED = new THREE.Color('#d11f2d')
const WHITE = new THREE.Color('#e9e9ee')

// Build a closed ribbon along the centreline between two lateral offsets (left-normal +).
function ribbon(innerOff, outerOff, y, colorFn) {
  const N = SAMPLE_COUNT
  const pos = []
  const col = colorFn ? [] : null
  const uv = []
  const uMax = Math.abs(outerOff - innerOff) / 2.5
  const idx = []
  for (let i = 0; i < N; i++) {
    const s = SAMPLES[i]
    const nx = -s.tz
    const nz = s.tx // left normal in XZ
    pos.push(s.x + nx * innerOff, y, s.z + nz * innerOff)
    pos.push(s.x + nx * outerOff, y, s.z + nz * outerOff)
    uv.push(0, i * 0.47, uMax, i * 0.47)
    if (col) {
      const c = colorFn(i)
      col.push(c.r, c.g, c.b, c.r, c.g, c.b)
    }
  }
  for (let i = 0; i < N; i++) {
    const a = 2 * i
    const b = 2 * i + 1
    const j = (i + 1) % N
    const c = 2 * j
    const d = 2 * j + 1
    idx.push(a, b, d, a, d, c)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function makeCheckerTexture() {
  const cols = 14
  const rows = 3
  const cell = 24
  const c = document.createElement('canvas')
  c.width = cols * cell
  c.height = rows * cell
  const ctx = c.getContext('2d')
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#f0f0f4' : '#101015'
      ctx.fillRect(x * cell, y * cell, cell, cell)
    }
  }
  return new THREE.CanvasTexture(c)
}

function makeAsphaltTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#2a2c33'
  ctx.fillRect(0, 0, 256, 256)
  const img = ctx.getImageData(0, 0, 256, 256)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 26
    d[i] += n; d[i + 1] += n; d[i + 2] += n
  }
  ctx.putImageData(img, 0, 0)
  for (let i = 0; i < 240; i++) {
    const g = 120 + Math.random() * 60
    ctx.fillStyle = `rgba(${g},${g},${g + 8},${Math.random() * 0.12})`
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2)
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

// dashed white centre line: short quads down the middle, with gaps
function dashedCenterGeo() {
  const half = 0.18
  const pos = []
  const idx = []
  const period = 5 // samples on, then off
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    if (Math.floor(i / period) % 2 !== 0) continue
    const j = (i + 1) % SAMPLE_COUNT
    const s = SAMPLES[i]
    const s2 = SAMPLES[j]
    const nx1 = -s.tz, nz1 = s.tx
    const nx2 = -s2.tz, nz2 = s2.tx
    const b = pos.length / 3
    pos.push(s.x + nx1 * half, 0.035, s.z + nz1 * half)
    pos.push(s.x - nx1 * half, 0.035, s.z - nz1 * half)
    pos.push(s2.x - nx2 * half, 0.035, s2.z - nz2 * half)
    pos.push(s2.x + nx2 * half, 0.035, s2.z + nz2 * half)
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export function Track() {
  const road = useMemo(() => ribbon(-HALF_WIDTH, HALF_WIDTH, 0.02), [])
  const centerLine = useMemo(dashedCenterGeo, [])
  const edgeL = useMemo(() => ribbon(HALF_WIDTH - 0.18, HALF_WIDTH, 0.025), [])
  const edgeR = useMemo(() => ribbon(-HALF_WIDTH, -HALF_WIDTH + 0.18, 0.025), [])
  const curbL = useMemo(
    () => ribbon(HALF_WIDTH, HALF_WIDTH + 0.7, 0.03, (i) => (Math.floor(i / 5) % 2 ? RED : WHITE)),
    [],
  )
  const curbR = useMemo(
    () => ribbon(-HALF_WIDTH - 0.7, -HALF_WIDTH, 0.03, (i) => (Math.floor(i / 5) % 2 ? WHITE : RED)),
    [],
  )
  const checker = useMemo(makeCheckerTexture, [])

  const asphalt = useMemo(
    () => new THREE.MeshStandardMaterial({ map: makeAsphaltTexture(), color: '#2e3038', roughness: 0.95, metalness: 0.0 }),
    [],
  )
  const edgeMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#d9d9e0', roughness: 0.7 }),
    [],
  )
  const curbMat = useMemo(
    () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }),
    [],
  )

  return (
    <group>
      <mesh geometry={road} material={asphalt} receiveShadow renderOrder={1} />
      <mesh geometry={centerLine} material={edgeMat} renderOrder={2} />
      <mesh geometry={edgeL} material={edgeMat} renderOrder={2} />
      <mesh geometry={edgeR} material={edgeMat} renderOrder={2} />
      <mesh geometry={curbL} material={curbMat} renderOrder={2} />
      <mesh geometry={curbR} material={curbMat} renderOrder={2} />

      {/* start / finish line */}
      <mesh
        position={[startPosition.x, 0.04, startPosition.z]}
        rotation={[-Math.PI / 2, 0, -startYaw]}
      >
        <planeGeometry args={[TRACK_WIDTH, 2.6]} />
        <meshStandardMaterial map={checker} roughness={0.6} />
      </mesh>
    </group>
  )
}
