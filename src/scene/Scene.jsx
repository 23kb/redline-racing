import { useEffect, useRef, useMemo } from 'react'
import * as THREE from 'three'
import { Physics, RigidBody, CuboidCollider } from '@react-three/rapier'
import { Environment, useEnvironment } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { Track } from '../game/Track'
import { LagunaTrack } from '../game/LagunaTrack'
import { Billboards } from '../game/Billboards'
import { Cars } from '../game/Cars'
import { Smoke } from '../game/Smoke'
import { SkidMarks } from '../game/SkidMarks'
import { Sparks } from '../game/Sparks'
import { Scenery } from '../game/Scenery'
import { ChaseCamera } from '../game/ChaseCamera'
import { FREE_ROAM } from '../game/config'
import { useGame } from '../state/store'
import { AutoQuality } from './AutoQuality'

const SUN = new THREE.Vector3(0.757, 0.36, 0.649).normalize() // bearing of the sun in sky.hdr, lifted a little

function makeGrassTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#26331e'
  ctx.fillRect(0, 0, 256, 256)
  const img = ctx.getImageData(0, 0, 256, 256)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 26
    d[i] += n * 0.6; d[i + 1] += n; d[i + 2] += n * 0.5
  }
  ctx.putImageData(img, 0, 0)
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = `rgba(${30 + Math.random() * 30},${60 + Math.random() * 45},${30 + Math.random() * 25},${Math.random() * 0.3})`
    ctx.beginPath()
    ctx.arc(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 18, 0, 7)
    ctx.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(110, 110)
  return t
}

// flat grass for the ?spline circuit only; Laguna brings its own terrain
function Ground() {
  const tex = useMemo(makeGrassTexture, [])
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[2400, 2400]} />
        <meshStandardMaterial map={tex} roughness={1} metalness={0} />
      </mesh>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[1200, 1, 1200]} position={[0, -1, 0]} />
      </RigidBody>
    </>
  )
}

// One shadow map that travels with the camera's view. Snapped to whole texels so edges don't crawl.
function Sun() {
  const ref = useRef()
  const high = useGame((s) => s.quality !== 'low')
  const { camera } = useThree()
  const t = useMemo(() => ({ at: new THREE.Vector3(), dir: new THREE.Vector3(), inv: new THREE.Matrix4(), rot: new THREE.Matrix4().lookAt(SUN, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)) }), [])
  const R = 48, size = high ? 2048 : 1024
  useEffect(() => { t.inv.copy(t.rot).invert() }, [t])
  useFrame(() => {
    const l = ref.current
    camera.getWorldDirection(t.dir)
    t.at.copy(camera.position).addScaledVector(t.dir, R * 0.62).applyMatrix4(t.inv)
    const px = (R * 2) / size
    t.at.x = Math.round(t.at.x / px) * px
    t.at.y = Math.round(t.at.y / px) * px
    t.at.applyMatrix4(t.rot)
    l.target.position.copy(t.at)
    l.position.copy(t.at).addScaledVector(SUN, 200)
    l.target.updateMatrixWorld()
  })
  return (
    <directionalLight
      key={size}
      ref={ref}
      castShadow
      intensity={3.4}
      color="#ffd9ae"
      shadow-mapSize={[size, size]}
      shadow-camera-near={20}
      shadow-camera-far={420}
      shadow-camera-left={-R}
      shadow-camera-right={R}
      shadow-camera-top={R}
      shadow-camera-bottom={-R}
      shadow-bias={-0.0002}
      shadow-normalBias={0.06}
    />
  )
}

export function Scene() {
  const fx = useRef({})
  const paused = useGame((s) => s.paused)
  const get = useThree((s) => s.get)
  useEffect(() => {
    if (import.meta.env.DEV) import('../dev/shot').then((m) => m.installShot(get))
  }, [get])

  return (
    <>
      <fog attach="fog" args={['#cdbfb0', 260, 2600]} />
      <Sun />
      <Environment files="/hdri/sky.hdr" background environmentIntensity={0.75} />

      <Physics gravity={[0, -9.81, 0]} timeStep={1 / 120} paused={paused}>
        {FREE_ROAM ? <LagunaTrack /> : <><Ground /><Track /></>}
        <Cars fx={fx} />
      </Physics>

      {FREE_ROAM ? <Billboards /> : <Scenery />}
      <SkidMarks />
      <Smoke />
      <Sparks ref={(s) => { fx.current.sparks = s }} />
      <ChaseCamera />
      <AutoQuality />
    </>
  )
}

useEnvironment.preload({ files: '/hdri/sky.hdr' }) // otherwise it waits for the track to finish first
