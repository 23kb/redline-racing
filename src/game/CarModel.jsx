import { useEffect, useMemo, useRef } from 'react'
import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useControls } from 'leva'
import * as THREE from 'three'
import { telemetry } from '../state/telemetry'
import { CAR } from './config'

// Realistic car from a GLB (three.js Ferrari — CC, Draco-compressed, separate wheels).
// Auto-fits scale + ride height from the model's bounding box, so it lands roughly right
// even though I can't see it. Fine-tune facing/colour live in the "Car model" Leva panel.
export function CarModel() {
  const { scene } = useGLTF('/models/car.glb', true) // 2nd arg = enable Draco
  const model = useMemo(() => scene.clone(true), [scene])

  const wheels = useMemo(
    () => ({
      fl: model.getObjectByName('wheel_fl'),
      fr: model.getObjectByName('wheel_fr'),
      rl: model.getObjectByName('wheel_rl'),
      rr: model.getObjectByName('wheel_rr'),
    }),
    [model],
  )

  // auto-fit: scale model to ~car length, drop it so wheels meet the ground
  const fit = useMemo(() => {
    model.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(model)
    const size = new THREE.Vector3()
    box.getSize(size)
    const len = Math.max(size.x, size.z) || 1
    const autoScale = 3.9 / len
    const baseY = -box.min.y * autoScale - 0.62
    return { autoScale, baseY }
  }, [model])

  const { rotationY, yTrim, bodyColor } = useControls('Car model', {
    rotationY: { value: Math.PI, min: 0, max: Math.PI * 2, step: Math.PI / 2 }, // snap to face the right way
    yTrim: { value: 0, min: -0.6, max: 0.6, step: 0.01 },
    bodyColor: '#c8102e',
  })

  useEffect(() => {
    model.traverse((o) => {
      if (!o.isMesh) return
      o.castShadow = true
      o.receiveShadow = true
      if (o.material && o.material.name === 'Body_Color') {
        o.material = o.material.clone()
        o.material.color = new THREE.Color(bodyColor)
        o.material.metalness = 0.6
        o.material.roughness = 0.35
      }
    })
    if (wheels.fl) wheels.fl.rotation.order = 'YXZ'
    if (wheels.fr) wheels.fr.rotation.order = 'YXZ'
  }, [model, bodyColor, wheels])

  const roll = useRef(0)
  useFrame((_, dt) => {
    roll.current += (telemetry.fwd / CAR.wheelRadius) * Math.min(dt, 0.05)
    const s = telemetry.steerAngle || 0
    if (wheels.rl) wheels.rl.rotation.x = roll.current
    if (wheels.rr) wheels.rr.rotation.x = roll.current
    if (wheels.fl) { wheels.fl.rotation.y = s; wheels.fl.rotation.x = roll.current }
    if (wheels.fr) { wheels.fr.rotation.y = s; wheels.fr.rotation.x = roll.current }
  })

  return (
    <primitive object={model} scale={fit.autoScale} rotation={[0, rotationY, 0]} position={[0, fit.baseY + yTrim, 0]} />
  )
}

useGLTF.preload('/models/car.glb', true)
