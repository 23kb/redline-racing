import { useRef, useMemo } from 'react'
import * as THREE from 'three'
import { Physics, RigidBody, CuboidCollider } from '@react-three/rapier'
import { Environment } from '@react-three/drei'
import { useControls } from 'leva'
import { Track } from '../game/Track'
import { LagunaTrack } from '../game/LagunaTrack'
import { Billboards } from '../game/Billboards'
import { Car } from '../game/Car'
import { Smoke } from '../game/Smoke'
import { Sparks } from '../game/Sparks'
import { Scenery } from '../game/Scenery'
import { ChaseCamera } from '../game/ChaseCamera'
import { FREE_ROAM } from '../game/config'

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

function Ground() {
  const tex = useMemo(makeGrassTexture, [])
  // Free-roam uses the GLB's own terrain — hide the procedural grass plane and sink the
  // collider far below the track so it only ever catches a fall, never interferes.
  const floorY = FREE_ROAM ? -40 : -1
  return (
    <>
      {!FREE_ROAM && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <planeGeometry args={[2400, 2400]} />
          <meshStandardMaterial map={tex} roughness={1} metalness={0} />
        </mesh>
      )}
      <RigidBody type="fixed" colliders={false} friction={1}>
        <CuboidCollider args={[1200, 1, 1200]} position={[0, floorY, 0]} />
      </RigidBody>
    </>
  )
}

export function Scene() {
  const chassisRef = useRef()
  const smokeRef = useRef()
  const sparksRef = useRef()
  const { debugPhysics } = useControls('World', { debugPhysics: false })

  return (
    <>
      <color attach="background" args={['#0e1118']} />
      <fog attach="fog" args={['#20232b', 120, 620]} />

      <hemisphereLight args={['#b9ccff', '#241c16', 0.3]} />
      <ambientLight intensity={0.08} />
      <directionalLight
        castShadow
        position={[90, 62, -46]}
        intensity={1.9}
        color="#ffd6a2"
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={1}
        shadow-camera-far={420}
        shadow-camera-left={-130}
        shadow-camera-right={130}
        shadow-camera-top={130}
        shadow-camera-bottom={-130}
        shadow-bias={-0.0004}
      />

      <Environment files="/hdri/sky.hdr" background backgroundBlurriness={0} />

      <Physics gravity={[0, -9.81, 0]} timeStep={1 / 60} debug={debugPhysics}>
        <Ground />
        {FREE_ROAM ? <LagunaTrack /> : <Track />}
        <Car chassisRef={chassisRef} smokeRef={smokeRef} sparksRef={sparksRef} />
      </Physics>

      {!FREE_ROAM && <Scenery />}
      {FREE_ROAM && <Billboards />}
      <Smoke ref={smokeRef} />
      <Sparks ref={sparksRef} />
      <ChaseCamera targetRef={chassisRef} />
    </>
  )
}
