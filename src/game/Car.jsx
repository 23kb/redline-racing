import { useRef, useMemo, useEffect } from 'react'
import { RigidBody, CuboidCollider, useBeforePhysicsStep } from '@react-three/rapier'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useTuning } from '../state/tuning'
import { CAR, TUNING, FREE_ROAM } from './config'
import { CarModel } from './CarModel'
import { useVehicleController } from './useVehicleController'
import { useKeyboard } from './input'
import { telemetry } from '../state/telemetry'
import { useGame } from '../state/store'
import { nearest, startPosition, startQuaternion, startYaw, HALF_WIDTH, CHECKPOINTS } from './trackPath'
import { lagunaSpawn } from './lagunaFit'
import { surface } from './surface'
import { recordSample, updateLap, resetLap, commitLapResult } from './lapTimer'

export function Car({ chassisRef, smokeRef, sparksRef }) {
  const controls = useKeyboard()
  const controllerRef = useVehicleController(chassisRef)

  const tmp = useMemo(
    () => ({ q: new THREE.Quaternion(), qi: new THREE.Quaternion(), v: new THREE.Vector3(), up: new THREE.Vector3() }),
    [],
  )
  const steer = useRef(0)
  const throttle = useRef(0)
  const ray = useMemo(() => new THREE.Raycaster(), [])
  const rayOrigin = useMemo(() => new THREE.Vector3(), [])
  const DOWN = useMemo(() => new THREE.Vector3(0, -1, 0), [])
  const surfTick = useRef(0)
  const lap = useRef({ start: 0, prog: 0, cps: CHECKPOINTS.map(() => false), flipT: 0, resetHeld: false, prevPhase: 'menu' })

  function doReset(now) {
    const c = chassisRef.current
    if (!c) return
    if (FREE_ROAM) {
      c.setTranslation({ x: lagunaSpawn.x, y: lagunaSpawn.y, z: lagunaSpawn.z }, true)
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), lagunaSpawn.yaw)
      c.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true)
    } else {
      c.setTranslation(startPosition, true)
      c.setRotation(startQuaternion, true)
    }
    c.setLinvel({ x: 0, y: 0, z: 0 }, true)
    c.setAngvel({ x: 0, y: 0, z: 0 }, true)
    steer.current = 0
    const L = lap.current
    L.start = now ?? performance.now()
    L.prog = 0
    L.cps = CHECKPOINTS.map(() => false)
    L.flipT = 0
    if (FREE_ROAM) resetLap(now ?? performance.now())
  }

  const resetNonce = useGame((s) => s.resetNonce)
  useEffect(() => {
    const id = setTimeout(() => doReset(performance.now()), 0)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetNonce])

  // rough-spot logger: clusters where the chassis gets kicked (pitch/roll jerks on bad
  // collider triangles) into a 6-unit grid. Press J in-game to dump the worst spots.
  const rough = useRef(new Map())
  function recordRough(x, z, j) {
    const gx = Math.round(x / 6) * 6
    const gz = Math.round(z / 6) * 6
    const key = gx + ',' + gz
    const e = rough.current.get(key) || { x: gx, z: gz, hits: 0, jerk: 0 }
    e.hits++
    e.jerk = Math.max(e.jerk, j)
    rough.current.set(key, e)
  }
  useEffect(() => {
    if (typeof window === 'undefined') return
    window.__redlineRough = () => {
      const list = [...rough.current.values()].sort((a, b) => b.hits - a.hits).slice(0, 15)
      console.table(list.map((e) => ({ x: e.x, z: e.z, hits: e.hits, jerk: +e.jerk.toFixed(1) })))
      return list
    }
    window.__redlineRoughClear = () => { rough.current.clear(); console.log('[REDLINE] rough spots cleared') }
  }, [])

  // fall/under-road logger: clusters where the car ends up BELOW the drivable world — either a
  // real fall (y < 0) or driving under the visual road surface (collider sits lower than the
  // visual mesh there). Press F in-game to dump the worst spots.
  const falls = useRef(new Map())
  function recordFall(x, z, y, kind = 'fall') {
    const gx = Math.round(x / 6) * 6
    const gz = Math.round(z / 6) * 6
    const key = kind + ' ' + gx + ',' + gz
    const e = falls.current.get(key) || { kind, x: gx, z: gz, hits: 0, minY: y }
    e.hits++
    e.minY = Math.min(e.minY, y)
    falls.current.set(key, e)
    if (e.hits <= 3) {
      console.log(`[REDLINE] ${kind.toUpperCase()} @ X ${x.toFixed(0)} Z ${z.toFixed(0)} Y ${y.toFixed(0)} (cell hit #${e.hits} — press F for the full dump)`)
    }
  }
  useEffect(() => {
    if (typeof window === 'undefined') return
    window.__redlineFalls = () => {
      const list = [...falls.current.values()].sort((a, b) => b.hits - a.hits).slice(0, 15)
      console.table(list.map((e) => ({ kind: e.kind, x: e.x, z: e.z, hits: e.hits, lowestY: e.minY })))
      return list
    }
    window.__redlineFallsClear = () => { falls.current.clear(); console.log('[REDLINE] fall log cleared') }
  }, [])

  useBeforePhysicsStep((world) => {
    const ctrl = controllerRef.current
    const c = chassisRef.current
    if (!ctrl || !c) return
    const dt = (world && world.timestep) || 1 / 60
    const now = performance.now()
    const cs = controls.current
    const t = useTuning.getState()
    const L = lap.current
    const phase = useGame.getState().phase
    const driving = phase === 'racing'

    // phase transitions
    if (phase !== L.prevPhase) {
      if (phase === 'countdown') doReset(now)
      if (phase === 'racing') { L.start = now; L.cps = CHECKPOINTS.map(() => false); L.prog = 0 }
      L.prevPhase = phase
    }

    // R = respawn (rising edge)
    if (cs.reset && !L.resetHeld) { doReset(now); L.resetHeld = true }
    if (!cs.reset) L.resetHeld = false

    // forward speed = velocity projected on the car's forward axis (reliably signed:
    // + = nose-first, - = reversing). currentVehicleSpeed() had the opposite convention.
    const lv0 = c.linvel()
    const rot0 = c.rotation()
    const fwdAxX = 2 * (rot0.x * rot0.z + rot0.w * rot0.y)
    const fwdAxZ = 1 - 2 * (rot0.x * rot0.x + rot0.y * rot0.y)
    const fwd = lv0.x * fwdAxX + lv0.z * fwdAxZ
    const speedKmh = Math.abs(fwd) * 3.6

    // off-track via distance from centreline (no spline in free-roam → never off-track)
    const pos = c.translation()
    const nr = FREE_ROAM ? null : nearest(pos.x, pos.z)
    // free-roam: "off-track" = not on the tarmac surface (raycast result) → dirt/grass skid
    const offTrack = FREE_ROAM ? !surface.onTarmac : nr.dist > HALF_WIDTH + 0.4

    // engine / brake
    // throttle builds up smoothly (realistic power delivery, not an instant on/off)
    const throttleTarget = driving && cs.forward ? 1 : 0
    throttle.current += (throttleTarget - throttle.current) * Math.min(1, dt * t.throttleRate)

    let engine = 0
    let brake = 0
    if (driving) {
      if (throttle.current > 0.01) {
        const falloff = THREE.MathUtils.clamp(1 - speedKmh / t.topSpeed, 0, 1)
        engine = t.engineForce * throttle.current * falloff
      }
      if (cs.back) {
        if (fwd > 0.6) brake = t.brakeForce
        else engine = -t.reverseForce
      }
      // engine braking — coasting off-throttle slows you naturally
      if (!cs.forward && !cs.back && Math.abs(fwd) > 1) brake = Math.max(brake, t.engineBrake)
      if (offTrack) engine *= 0.6 // bogs a little in dirt
    }

    // steering (eased, tightened at speed)
    let steerTarget = 0
    if (driving) {
      const dir = (cs.left ? 1 : 0) - (cs.right ? 1 : 0)
      const sf = THREE.MathUtils.clamp(speedKmh / t.topSpeed, 0, 1)
      steerTarget = dir * THREE.MathUtils.lerp(t.maxSteer, t.highSpeedSteer, sf)
    }
    steer.current += (steerTarget - steer.current) * Math.min(1, dt * t.steerLerp)

    // apply to wheels
    for (let i = 0; i < CAR.wheels.length; i++) {
      const w = CAR.wheels[i]
      ctrl.setWheelEngineForce(i, w.drive ? engine : 0)
      if (w.front) ctrl.setWheelSteering(i, steer.current)
      let b = brake
      if (cs.handbrake && driving && !w.front) b += 2 // hard rear lock — fixed, NOT tied to the (now tiny) service brakeForce
      ctrl.setWheelBrake(i, b)
      let grip = w.front ? t.gripFront : t.gripRear
      if (!w.front) {
        // traction curve: rear grip falls from peak toward min as it slides (GTA-style),
        // so once the tail steps out it keeps sliding until you scrub off the slip angle.
        grip -= t.slipFalloff * telemetry.drift
        // power oversteer: throttle + steering at speed eases the tail out
        const slideSpeed = THREE.MathUtils.clamp((speedKmh - 25) / 60, 0, 1)
        const steerAmt = Math.abs(steer.current) / Math.max(0.001, t.maxSteer)
        grip -= t.powerSlide * throttle.current * steerAmt * slideSpeed
      }
      if (cs.handbrake && driving && w.drive) grip = t.driftGrip
      if (offTrack) grip *= t.dirtGripMul // dirt/grass = low grip = skid
      ctrl.setWheelFrictionSlip(i, Math.max(0.3, grip))
    }
    ctrl.updateVehicle(dt)

    // drift assist — damp excess yaw while sliding so the car HOLDS a drift angle instead of
    // spinning out. BUT during a handbrake pull we WANT the tail to swing, so cut the damping right
    // down — otherwise the assist cancels the rotation and the handbrake feels like it does nothing.
    if (driving && (telemetry.drift > 0.2 || cs.handbrake)) {
      const av = c.angvel()
      const da = cs.handbrake ? t.driftAssist * 0.5 : t.driftAssist
      c.applyTorqueImpulse({ x: 0, y: -av.y * da * CAR.mass * dt * 10, z: 0 }, true)
    }

    // barrier — bounce OFF it (reflect the outward velocity) instead of sticking to it
    if (driving && !FREE_ROAM && nr.dist > HALF_WIDTH + t.wallStart) {
      const over = Math.min(nr.dist - (HALF_WIDTH + t.wallStart), 8)
      const inv = 1 / (nr.dist || 1)
      const inX = (nr.cx - pos.x) * inv
      const inZ = (nr.cz - pos.z) * inv
      const outVel = -(lv0.x * inX + lv0.z * inZ) // speed heading off-track
      const bounce = outVel > 0 ? outVel * (1 + t.wallBounce) * CAR.mass : 0
      const spring = over * t.wallPush * CAR.mass * dt * 0.5
      c.applyImpulse({ x: inX * (bounce + spring), y: 0, z: inZ * (bounce + spring) }, true)
    }

    // grounded?
    let grounded = false
    for (let i = 0; i < CAR.wheels.length; i++) {
      try { if (ctrl.wheelIsInContact(i)) grounded = true } catch { grounded = true }
    }

    // rough-spot detection: a sudden pitch/roll spike (avx/avz) while grounded = a bump on a
    // bad collider triangle. Yaw (avy) is steering, so it's excluded. Logs where it happens.
    if (FREE_ROAM && driving && grounded && speedKmh > 15) {
      const av = c.angvel()
      const pr = Math.hypot(av.x, av.z)
      if (pr > 2.2 && pr - (L.prevPR || 0) > 0.9) recordRough(pos.x, pos.z, pr)
      L.prevPR = pr
    } else {
      L.prevPR = 0
    }

    // drift = lateral slip in car space
    const lv = c.linvel()
    const rot = c.rotation()
    tmp.q.set(rot.x, rot.y, rot.z, rot.w)
    tmp.qi.copy(tmp.q).invert()
    tmp.v.set(lv.x, lv.y, lv.z).applyQuaternion(tmp.qi)
    const drift = THREE.MathUtils.clamp(Math.abs(tmp.v.x) / (Math.abs(tmp.v.z) + 6), 0, 1)

    // telemetry
    telemetry.speed = speedKmh
    telemetry.fwd = fwd
    telemetry.drift = drift
    telemetry.grounded = grounded
    telemetry.offTrack = offTrack
    telemetry.lapProgress = FREE_ROAM ? 0 : nr.progress
    telemetry.x = pos.x
    telemetry.y = pos.y
    telemetry.z = pos.z
    telemetry.heading = Math.atan2(2 * (rot.w * rot.y + rot.x * rot.z), 1 - 2 * (rot.y * rot.y + rot.x * rot.x))
    telemetry.throttle = driving && cs.forward ? 1 : 0
    telemetry.brake = driving && cs.back && fwd > 0.6 ? 1 : 0 // service braking only (not engine-brake coast)
    telemetry.handbrake = driving && cs.handbrake ? 1 : 0
    telemetry.steer = steer.current / Math.max(0.001, t.maxSteer)
    telemetry.steerAngle = steer.current
    const ratio = THREE.MathUtils.clamp(speedKmh / t.topSpeed, 0, 1)
    const gf = ratio * 6
    telemetry.gear = Math.min(6, Math.floor(gf) + 1)
    const inGear = gf - Math.floor(gf)
    telemetry.rpm = THREE.MathUtils.clamp(driving && cs.forward ? 0.28 + 0.72 * inGear : 0.12 + ratio * 0.5, 0, 1)

    if (typeof window !== 'undefined') {
      const upY = tmp.up.set(0, 1, 0).applyQuaternion(tmp.q).y
      window.__dbg = { py: +pos.y.toFixed(2), vy: +lv.y.toFixed(2), up: +upY.toFixed(2), fwd: +fwd.toFixed(2), speed: +speedKmh.toFixed(1), drift: +drift.toFixed(2), offTrack, grounded, dist: nr ? +nr.dist.toFixed(1) : 0, engine: +engine.toFixed(1) }
    }

    // lap timing
    if (driving && !FREE_ROAM) {
      // spline-based (old procedural track)
      telemetry.currentLap = now - L.start
      const p = nr.progress
      CHECKPOINTS.forEach((cp, k) => { if (!L.cps[k] && p >= cp && p < cp + 0.25) L.cps[k] = true })
      if (L.prog > 0.8 && p < 0.2) {
        const elapsed = now - L.start
        if (L.cps.every(Boolean) && elapsed > 4000) {
          useGame.getState().completeLap(elapsed)
          L.start = now
          L.cps = CHECKPOINTS.map(() => false)
        }
      }
      L.prog = p
    } else if (driving && FREE_ROAM) {
      // gate-based on the traced Laguna centreline (Phase C). Also feeds the recorder.
      recordSample(pos.x, pos.z)
      const elapsed = updateLap(pos.x, pos.z, now)
      if (elapsed > 0) {
        const isPB = useGame.getState().completeLap(elapsed)
        commitLapResult(isPB) // on a PB, this lap's splits become the delta reference
      }
    } else {
      telemetry.currentLap = 0
    }

    // auto-respawn if flipped and stopped (both modes)
    if (driving) {
      tmp.up.set(0, 1, 0).applyQuaternion(tmp.q)
      if (tmp.up.y < 0.2 && speedKmh < 4) { L.flipT += dt; if (L.flipT > 2.5) doReset(now) }
      else L.flipT = 0
    }

    // fell off / through the track collider → re-drop on the circuit (and remember where).
    // y < 0 is always wrong (the whole collider sits at y ≥ 0), so respawn immediately
    // instead of waiting for -15 — less time staring at the void.
    if (driving && FREE_ROAM && pos.y < 0) {
      recordFall(pos.x, pos.z, pos.y, 'fall')
      doReset(now)
    }
  })

  // visuals: spin + steer wheels, kick up tyre smoke
  useFrame(() => {
    const c = chassisRef.current
    if (!c) return

    // surface grip: raycast straight down against the tarmac meshes (throttled to ~12Hz).
    // hit = on road (grippy); miss = dirt/grass → skid. Cheap because it only tests the
    // tarmac material's geometry, not the whole 87k-tri visual. ALSO doubles as the
    // under-road detector: if the visual road surface sits >2 m ABOVE the car, the collider
    // has dropped below the visual mesh there (the "driving under the map" report).
    if (FREE_ROAM && surface.tarmacMeshes.length) {
      surfTick.current = (surfTick.current + 1) % 5
      if (surfTick.current === 0) {
        const p = c.translation()
        rayOrigin.set(p.x, p.y + 1.2, p.z)
        ray.set(rayOrigin, DOWN)
        ray.far = 6
        const hits = ray.intersectObjects(surface.tarmacMeshes, false)
        surface.onTarmac = hits.length > 0
        if (hits.length && hits[0].point.y - p.y > 2 && useGame.getState().phase === 'racing' && telemetry.speed > 5) {
          recordFall(p.x, p.z, p.y, 'under-road')
        }
      }
    }

    const sm = smokeRef?.current
    if (sm && c) {
      const driving = useGame.getState().phase === 'racing'
      const wantSmoke =
        driving && telemetry.grounded && telemetry.speed > 20 &&
        (telemetry.drift > 0.5 || controls.current.handbrake)
      if (wantSmoke) {
        const pos = c.translation()
        const rot = c.rotation()
        tmp.q.set(rot.x, rot.y, rot.z, rot.w)
        const strength = telemetry.drift
        // emit at the rear contact patch: chassis Y minus ~ride height (world-space — the
        // old flat track let us hardcode y=0.12; Laguna has hills, so follow the car now)
        const gy = pos.y - 0.62
        const puffs = telemetry.drift > 0.7 ? 2 : 1
        for (let n = 0; n < puffs; n++) {
          for (const w of [CAR.wheels[2], CAR.wheels[3]]) {
            tmp.v.set(w.x, -0.32, w.z).applyQuaternion(tmp.q)
            sm.emit(
              pos.x + tmp.v.x + (Math.random() - 0.5) * 0.25,
              gy,
              pos.z + tmp.v.z + (Math.random() - 0.5) * 0.25,
              strength,
            )
          }
        }
      }
    }
  })

  return (
    <RigidBody
      ref={chassisRef}
      colliders={false}
      canSleep={false}
      ccd
      linearDamping={TUNING.linearDamp}
      angularDamping={TUNING.angularDamp}
      position={[startPosition.x, startPosition.y, startPosition.z]}
      rotation={[0, startYaw, 0]}
      onCollisionEnter={() => {
        const sp = telemetry.speed
        const s = THREE.MathUtils.clamp(sp / 260, 0, 0.22)
        if (s > (telemetry.shake || 0)) telemetry.shake = s
        if (typeof window !== 'undefined' && window.__redlineImpact) window.__redlineImpact(s)
        // collision sparks — only on a real impact at speed, not low-speed nudges
        const sk = sparksRef?.current
        const c = chassisRef.current
        if (sk && c && sp > 22) {
          const p = c.translation()
          sk.emit(p.x, p.y + 0.1, p.z, Math.min(14, 4 + Math.round(sp / 14)))
        }
      }}
    >
      {/* restitution gives the bounce-off when the body hits a wall (wheels are raycast, so the
          chassis cuboid only ever touches walls/big hits — safe to make it springy) */}
      <CuboidCollider args={CAR.half} density={0} friction={0.5} restitution={0.4} />
      <CarModel />
    </RigidBody>
  )
}
