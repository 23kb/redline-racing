import { useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { telemetry } from '../state/telemetry'
import { useGame } from '../state/store'
import { course, race, session } from './session'
import { sample } from './course'

const { clamp, damp } = THREE.MathUtils
export const CAMERAS = ['chase', 'far', 'hood']
const RIG = {
  chase: { back: 5.6, up: 1.75, look: 1.05, fov: 56 },
  far: { back: 8.4, up: 2.7, look: 1.1, fov: 54 },
}

// Reads the car's rendered (interpolated) transform, not the physics body: the body moves in
// fixed steps and following it directly makes the car judder on any fast display.
export function ChaseCamera() {
  const { camera } = useThree()
  const t = useMemo(() => ({
    q: new THREE.Quaternion(), pos: new THREE.Vector3(), want: new THREE.Vector3(), look: new THREE.Vector3(), up: new THREE.Vector3(), fwd: new THREE.Vector3(),
    s: new THREE.Vector3(), yaw: 0, pitch: 0, lag: 0, phase: '', shot: { until: 0, kind: 0, car: 0, at: new THREE.Vector3() }, clock: 0,
  }), [])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const { phase, camera: mode, paused } = useGame.getState()
    const car = phase === 'menu' ? race.cars[t.shot.car % Math.max(1, race.cars.length)] : session.player
    if (!car?.object || paused) return
    t.clock += dt
    car.object.updateWorldMatrix(true, false)
    car.object.matrixWorld.decompose(t.pos, t.q, t.s)
    if (t.pos.y < -100) return
    t.fwd.set(0, 0, 1).applyQuaternion(t.q)
    const cut = t.phase !== phase && (phase === 'countdown' || phase === 'menu')
    if (t.phase !== phase) { t.phase = phase; t.since = t.clock; if (phase === 'menu') t.shot.until = 0 }

    if (phase === 'menu') return cinematic(camera, t, car)
    if (phase === 'finished') return orbit(camera, t, dt)

    const k = clamp(telemetry.speed / 260, 0, 1)
    if (mode === 'hood') {
      camera.position.set(0, 0.56, 1.0).applyQuaternion(t.q).add(t.pos)
      t.look.set(0, 0.5, 14).applyQuaternion(t.q).add(t.pos)
      t.up.set(0, 1, 0).applyQuaternion(t.q)
      camera.up.lerp(t.up, 0.4).normalize()
      shake(camera, dt, k)
      camera.lookAt(t.look)
      camera.up.set(0, 1, 0)
      return fov(camera, 66 + k * 12, dt)
    }

    // Swing towards where the car is GOING, so a slide shows its angle instead of hiding it.
    const rig = RIG[mode] || RIG.chase
    const going = session.player.veh.slide * clamp(telemetry.speed / 40 - 0.3, 0, 1) * 0.55
    const yaw = Math.atan2(t.fwd.x, t.fwd.z) + clamp(going, -0.6, 0.6)
    const pitch = Math.asin(clamp(t.fwd.y, -1, 1))
    if (cut) { t.yaw = yaw; t.pitch = pitch; t.lag = 0 }
    let d = yaw - t.yaw
    d -= Math.PI * 2 * Math.round(d / (Math.PI * 2))
    t.yaw += d * (1 - Math.exp(-dt * 7.5))
    t.pitch = damp(t.pitch, pitch, 4, dt)
    // falls back under power, closes up under braking
    const speed = telemetry.fwd
    const accel = (speed - (t.prev ?? speed)) / Math.max(dt, 1e-3)
    t.prev = speed
    t.lag = damp(t.lag, clamp(accel * 0.035, -0.5, 0.45), 3, dt)

    const back = rig.back + t.lag + k * 0.5
    const side = phase === 'countdown' ? introSwing(t.clock - t.since) : 0
    const a = t.yaw + side, up = rig.up + side * 0.15
    t.want.set(-Math.sin(a) * back, up - Math.sin(t.pitch) * back * 0.85, -Math.cos(a) * back).add(t.pos)
    camera.position.copy(t.want)
    t.look.set(Math.sin(t.yaw) * 4, rig.look + Math.sin(t.pitch) * 4, Math.cos(t.yaw) * 4).multiplyScalar(1 - Math.min(1, Math.abs(side)) * 0.7).add(t.pos)
    t.look.y = Math.max(t.look.y, t.pos.y + 0.4)
    shake(camera, dt, k)
    camera.lookAt(t.look)
    fov(camera, rig.fov + k * k * 13, dt)
  })
  return null
}

const introSwing = (s) => 2.5 * Math.pow(1 - clamp(s / 2.6, 0, 1), 3)

function fov(camera, to, dt) {
  camera.fov = damp(camera.fov, to, 5, dt)
  camera.updateProjectionMatrix()
}

function shake(camera, dt, k) {
  const s = telemetry.shake
  const rumble = telemetry.grounded ? k * k * 0.006 + (telemetry.offTrack ? 0.03 : telemetry.kerb * 0.012) * clamp(telemetry.speed / 60, 0, 1) : 0
  const amp = s * 0.7 + rumble
  camera.position.x += (Math.random() - 0.5) * amp
  camera.position.y += (Math.random() - 0.5) * amp
  telemetry.shake = s < 0.002 ? 0 : s * Math.exp(-dt * 7)
}

function orbit(camera, t, dt) {
  const a = Math.atan2(t.fwd.x, t.fwd.z) + 2.4 + Math.sin((t.clock - t.since) * 0.22) * 0.9
  t.want.set(Math.sin(a) * 6.2, 1.25, Math.cos(a) * 6.2).add(t.pos)
  camera.position.lerp(t.want, 1 - Math.exp(-dt * 5))
  camera.lookAt(t.pos.x, t.pos.y + 0.2, t.pos.z)
  fov(camera, 46, dt)
}

// Behind the menu: TV-style coverage of the AI field.
function cinematic(camera, t, car) {
  const s = t.shot
  if (t.clock > s.until) {
    s.kind = (s.kind + 1) % 3
    s.car = Math.floor(Math.random() * race.cars.length)
    s.until = t.clock + 6.5
    const p = sample(course, car.loc.s + 75)
    const o = p.right + 3.5
    s.at.set(p.x - p.tz * o, p.y + 2.2, p.z + p.tx * o)
    return
  }
  if (s.kind === 1) {
    camera.position.copy(s.at)
    camera.lookAt(t.pos)
    camera.fov = clamp(640 / Math.max(9, camera.position.distanceTo(t.pos)), 14, 58)
  } else {
    const a = Math.atan2(t.fwd.x, t.fwd.z) + (s.kind === 2 ? 0.55 + (s.until - t.clock) * 0.06 : Math.PI - 0.5 + (s.until - t.clock) * 0.05)
    const r = s.kind === 2 ? 7.5 : 6.4
    camera.position.set(Math.sin(a) * r, s.kind === 2 ? 1.45 : 1.9, Math.cos(a) * r).add(t.pos)
    camera.lookAt(t.pos.x, t.pos.y + 0.35, t.pos.z)
    camera.fov = 46
  }
  camera.updateProjectionMatrix()
}
