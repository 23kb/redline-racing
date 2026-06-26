import { useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { telemetry } from '../state/telemetry'

// Smooth chase cam: sits behind/above the car, lags slightly, rises and widens FOV
// with speed, and can be kicked by impacts (shake set on telemetry by the car).
export function ChaseCamera({ targetRef }) {
  const { camera } = useThree()
  const t = useMemo(
    () => ({
      q: new THREE.Quaternion(),
      offset: new THREE.Vector3(),
      desired: new THREE.Vector3(),
      look: new THREE.Vector3(),
      pos: new THREE.Vector3(),
      shake: new THREE.Vector3(),
    }),
    [],
  )

  useFrame((_, dt) => {
    const body = targetRef.current
    if (!body) return
    const tr = body.translation()
    const rot = body.rotation()
    t.q.set(rot.x, rot.y, rot.z, rot.w)
    t.pos.set(tr.x, tr.y, tr.z)

    const k = THREE.MathUtils.clamp(telemetry.speed / 240, 0, 1)

    // desired position: behind (-Z) and above the car, in car space.
    // Stay close with almost no pull-back so the car keeps its size at speed.
    t.offset.set(0, 1.7 + k * 0.15, -(4.6 + k * 0.35)).applyQuaternion(t.q)
    t.desired.copy(t.pos).add(t.offset)

    // frame-rate-independent smoothing (heavier lag at low dt)
    const a = 1 - Math.pow(0.0016, dt)
    camera.position.lerp(t.desired, a)

    // impact shake decays on telemetry.shake (set by car on collisions)
    const s = telemetry.shake || 0
    if (s > 0.001) {
      camera.position.x += (Math.random() - 0.5) * s
      camera.position.y += (Math.random() - 0.5) * s
      telemetry.shake = s * Math.pow(0.0001, dt) // fast decay
    }

    // look a little ahead of the car for a sense of speed
    t.look.set(0, 0.9, 5).applyQuaternion(t.q).add(t.pos)
    camera.lookAt(t.look)

    // narrower FOV = longer lens = the car reads full-size, not a toy. Barely opens with speed.
    const targetFov = 44 + k * 2
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4)
    camera.updateProjectionMatrix()
  })

  return null
}
