import { useEffect, useMemo, useRef } from 'react'
import { RigidBody, CuboidCollider, useRapier, useBeforePhysicsStep, useAfterPhysicsStep } from '@react-three/rapier'
import { useFrame } from '@react-three/fiber'
import { useTuning } from '../state/tuning'
import { useGame } from '../state/store'
import { telemetry } from '../state/telemetry'
import { CAR, FREE_ROAM, TUNING } from './config'
import { CarModel, GhostCar } from './CarModel'
import { createVehicle, steerFromKeys, steerHelp, REDLINE, IDLE } from './vehicle'
import { useKeyboard, readGamepad } from './input'
import { useJevDriver, towRequest } from './jevDriver'
import { course, race, session, begin, saveGhost, RIVALS } from './session'

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const approach = (v, to, by) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by))

function CarBody({ entry }) {
  const ref = useRef()
  const { world, rapier } = useRapier()
  useEffect(() => {
    const surfaceOf = FREE_ROAM ? (hit) => session.surfaceOf(hit) : () => (entry.loc?.over > 0.4 ? 1 : 2)
    entry.veh = createVehicle(rapier, world, ref.current, { surfaceOf })
    race.add(entry)
    session.entries[entry.id] = entry
    if (entry.isPlayer) session.player = entry
    if (session.entries.filter(Boolean).length === RIVALS.length + 1) {
      session.ready = true
      begin('attract')
      useGame.setState({ ready: true })
    }
    return () => { session.ready = false }
  }, [entry, rapier, world])

  return (
    <RigidBody ref={ref} colliders={false} canSleep={false} ccd position={[entry.id * 6, 60, 0]}>
      <CuboidCollider args={CAR.half} position={[0, CAR.colliderY, 0]} density={0} friction={0.2} restitution={0.15} />
      <group ref={(g) => { entry.object = g }}>
        <CarModel entry={entry} />
      </group>
    </RigidBody>
  )
}

export function Cars({ fx }) {
  const controls = useKeyboard()
  useJevDriver(controls)
  const pad = useRef({})
  const keys = useRef({ throttle: 0, steer: 0, resetHeld: false })
  const entries = useMemo(
    () => [{ id: 0, name: 'You', isPlayer: true, skill: 1, active: true }, ...RIVALS.map((r, i) => ({ id: i + 1, active: true, ...r }))],
    [],
  )

  useEffect(() => {
    race.onLap = (car, lap) => {
      if (!car.isPlayer || race.mode === 'attract') return
      useGame.getState().completeLap(lap.time * 1000, lap.valid)
      if (race.mode === 'trial' && lap.valid && !(session.ghost?.time <= lap.time) && !globalThis.__jevDriving) {
        saveGhost(lap.time, lap.trace)
        car.bestTrace = session.ghost.trace
      }
    }
    race.onFinish = (results) => useGame.getState().finish(results)
  }, [])

  useBeforePhysicsStep((world) => {
    const me = session.player
    if (!session.ready || !me) return
    const dt = world.timestep
    const { phase } = useGame.getState()
    const cs = controls.current, g = pad.current, k = keys.current, I = me.veh.input

    if (phase === 'racing' || phase === 'countdown') {
      if (towRequest.pending) { towRequest.pending = false; race.putBack(me) }
      const reset = cs.reset || g.reset
      if (reset && !k.resetHeld && phase === 'racing') race.putBack(me)
      k.resetHeld = reset
      k.throttle = approach(k.throttle, cs.forward ? 1 : 0, dt * (cs.forward ? 5 : 10)) // keys are on/off, feet aren't
      I.throttle = Math.max(k.throttle, g.throttle || 0)
      I.brake = Math.max(cs.back ? 1 : 0, g.brake || 0)
      // a driver can hand in a proportional axis (+1 = full left); keys stay on/off
      k.steer = steerFromKeys(k.steer, (cs.left ? 1 : 0) - (cs.right ? 1 : 0), me.veh.speed, dt)
      const help = g.on || cs.handbrake || !me.loc ? 0 : useTuning.getState().steerHelp * steerHelp(me.veh, me.heading, course, me.loc.index)
      I.steer = typeof cs.axis === 'number' ? cs.axis : clamp(k.steer + help + (g.steer || 0), -1, 1)
      I.handbrake = cs.handbrake || !!g.handbrake
    }
    race.step(dt, useTuning.getState(), TUNING)
    for (const c of race.cars) { const v = c.veh.body.linvel(); c.vx = v.x; c.vy = v.y; c.vz = v.z }
    publish(me, phase)
  })

  // Whatever speed the solver took away between our forces and now was a collision.
  useAfterPhysicsStep(() => {
    if (!session.ready) return
    for (const c of race.cars) {
      const v = c.veh.body.linvel()
      const dx = v.x - c.vx, dz = v.z - c.vz, hit = Math.hypot(dx, dz)
      if (hit < 1.2 || !(hit < 200)) continue
      const p = c.pos
      fx.current?.sparks?.emit(p.x - (dx / hit) * 1.1, p.y - 0.1, p.z - (dz / hit) * 1.1, Math.min(16, 3 + Math.round(hit * 1.5)))
      if (c.isPlayer && useGame.getState().phase !== 'menu') {
        const s = clamp(hit / 26, 0.04, 0.5)
        telemetry.shake = Math.max(telemetry.shake, s)
        window.__redlineImpact?.(s)
      }
    }
  })

  useFrame(() => { pad.current = readGamepad() })

  return (
    <>
      {entries.map((e) => <CarBody key={e.id} entry={e} />)}
      <GhostCar />
    </>
  )
}

function publish(me, phase) {
  const { veh } = me, T = telemetry
  T.speed = Math.abs(veh.speed) * 3.6
  T.fwd = veh.speed
  T.rpm = clamp((veh.rpm - IDLE) / (REDLINE - IDLE), 0, 1)
  T.gear = veh.gear
  T.throttle = veh.gear < 0 ? veh.input.brake : veh.input.throttle
  T.brake = veh.speed > 0.6 && !veh.hold ? veh.input.brake : 0
  T.handbrake = veh.input.handbrake && phase === 'racing' ? 1 : 0
  T.steer = veh.steer
  T.steerAngle = veh.steerAngle
  T.drift = clamp(Math.abs(veh.slide) * 1.8, 0, 1)
  T.skid = veh.hold ? 0 : Math.max(...veh.wheels.map((w) => (w.contact && w.surface !== 1 && w.surface !== 0 ? w.slip : 0)))
  T.kerb = Math.max(...veh.wheels.map((w) => (w.contact && w.surface === 3 ? 1 : 0)))
  T.grounded = veh.grounded
  T.offTrack = !veh.onRoad
  T.x = me.pos.x
  T.y = me.pos.y
  T.z = me.pos.z
  T.heading = me.heading
  T.currentLap = me.lapTime * 1000
}
