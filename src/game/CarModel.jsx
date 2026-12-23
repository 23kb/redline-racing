import { useMemo, useRef } from 'react'
import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useGame } from '../state/store'
import { CAR, RIDE_HEIGHT } from './config'
import { race, session } from './session'
import { ghostAt } from './race'

const PLAYER_GLB = '/models/car.glb' // three.js Ferrari (CC), lightened by tools/bake-car.mjs
const FIELD_GLB = '/models/car-ai.glb'
const DRACO = '/draco/' // the decoder ships with the game, so it loads without Google's CDN
const HUB_Y = 0.358 // wheel centre above ground in the model
const STATIC_COMP = (CAR.mass * 9.81) / 4 / CAR.suspension.stiffness
const WHEELS = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'] // same order as CAR.wheels

// The source file gives every part the same dull plastic. Give each one its real surface.
const LOOK = {
  Glass_Gray: { color: '#0b0f14', metalness: 0, roughness: 0.03, transparent: true, opacity: 0.42 },
  metal_chrome: { color: '#dfe3e8', metalness: 1, roughness: 0.08 },
  metal_gray: { color: '#565b63', metalness: 1, roughness: 0.3 },
  Leather: { color: '#1a1614', metalness: 0, roughness: 0.75 },
  Interior_light: { color: '#17181b', metalness: 0, roughness: 0.8 },
  Interior_dark: { color: '#0c0d0f', metalness: 0, roughness: 0.8 },
  Carpet: { color: '#0b0b0c', metalness: 0, roughness: 1 },
  plastic_gray: { color: '#15171a', metalness: 0, roughness: 0.6 },
  Tires: { color: '#0d0d0e', metalness: 0, roughness: 0.92 },
  Carbon_Fiber: { color: '#101214', metalness: 0.4, roughness: 0.35 },
  Projector_Glass: { color: '#ffffff', emissive: '#fff4dd', emissiveIntensity: 2.2 },
  Turn_Signal_LED: { color: '#ffffff', emissive: '#dfeaff', emissiveIntensity: 1.6 },
}

function dress(scene, paint, tail) {
  const model = scene.clone(true)
  model.traverse((o) => {
    if (!o.isMesh) return
    o.castShadow = true
    const n = o.material.name
    if (n === 'Body_Color') o.material = paint
    else if (n === 'Taillight_Glass') o.material = tail
    else if (LOOK[n]) {
      o.material = o.material.clone()
      const { color, emissive, ...rest } = LOOK[n]
      Object.assign(o.material, rest)
      o.material.color.set(color)
      if (emissive) o.material.emissive.set(emissive)
      if (n === 'Glass_Gray') { o.castShadow = false; o.renderOrder = 2 }
    }
  })
  return model
}

const blob = (() => {
  let tex
  return () => {
    if (tex) return tex
    const c = document.createElement('canvas')
    c.width = 64; c.height = 128
    const x = c.getContext('2d')
    x.filter = 'blur(9px)'
    x.fillStyle = '#000'
    x.fillRect(13, 14, 38, 100)
    return (tex = new THREE.CanvasTexture(c))
  }
})()

export function CarModel({ entry }) {
  const { scene } = useGLTF(entry.isPlayer ? PLAYER_GLB : FIELD_GLB, DRACO)
  const playerColor = useGame((s) => s.carColor)
  const color = entry.isPlayer ? playerColor : entry.color
  const root = useRef()

  const { model, paint, tail, wheels } = useMemo(() => {
    const paint = new THREE.MeshPhysicalMaterial({ metalness: 0.3, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.85 })
    const tail = new THREE.MeshStandardMaterial({ color: '#7a0610', roughness: 0.25, emissive: '#ff1020', emissiveIntensity: 0.5 })
    const model = dress(scene, paint, tail)
    const wheels = WHEELS.map((n) => model.getObjectByName(n))
    wheels.forEach((w) => { w.rotation.order = 'YXZ' })
    return { model, paint, tail, wheels }
  }, [scene])
  useMemo(() => { paint.color.set(color); entry.color = color }, [paint, color, entry])

  useFrame(() => {
    const { veh } = entry
    if (!veh || !root.current) return
    root.current.visible = entry.active
    if (!entry.active) return
    for (let i = 0; i < 4; i++) {
      const w = wheels[i], s = veh.wheels[i]
      // the model faces backwards (rotated half a turn), so rolling forward is negative here
      w.rotation.x = -s.spin
      w.rotation.y = CAR.wheels[i].front ? veh.steerAngle : 0
      w.position.y = HUB_Y + s.comp - STATIC_COMP
    }
    tail.emissiveIntensity = (veh.input.brake > 0.05 && veh.speed > -0.5) || veh.hold ? 4.5 : 0.5
  })

  return (
    <group ref={root}>
      <primitive object={model} rotation={[0, Math.PI, 0]} position={[0, -RIDE_HEIGHT, 0.17]} />
      {/* soft contact shadow: keeps the car sitting ON the road in any light */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -RIDE_HEIGHT + 0.035, 0]} renderOrder={1}>
        <planeGeometry args={[2.9, 5.7]} />
        <meshBasicMaterial map={blob()} transparent opacity={0.72} depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
    </group>
  )
}

// Your best time-trial lap, driven back at you.
export function GhostCar() {
  const { scene } = useGLTF(FIELD_GLB, DRACO)
  const ref = useRef()
  const pose = useMemo(() => [], [])
  const model = useMemo(() => {
    const m = scene.clone(true)
    const mat = new THREE.MeshBasicMaterial({ color: '#36e0ff', transparent: true, opacity: 0.16, depthWrite: false })
    m.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = false } })
    return m
  }, [scene])
  useFrame(() => {
    const g = ref.current, me = session.player
    const on = race.mode === 'trial' && race.live && me?.total > 0 && session.ghost && ghostAt(session.ghost.trace, me.lapTime, pose)
    g.visible = !!on && Math.hypot(pose[0] - me.pos.x, pose[2] - me.pos.z) > 3.5 // don't sit inside your own car
    if (!on) return
    g.position.set(pose[0], pose[1], pose[2])
    g.quaternion.set(pose[3], pose[4], pose[5], pose[6]).normalize()
  })
  return (
    <group ref={ref} visible={false}>
      <primitive object={model} rotation={[0, Math.PI, 0]} position={[0, -RIDE_HEIGHT, 0.17]} />
    </group>
  )
}

useGLTF.preload(PLAYER_GLB, DRACO)
useGLTF.preload(FIELD_GLB, DRACO)
