// The car. Four suspension rays, a slip-angle tyre per wheel, an engine with a real gearbox,
// and aero, all pushed into one Rapier rigid body. The player and the AI drive the same car.
//
// No React or three.js in here, so test-physics.mjs runs this exact file headless.
import { CAR } from './config.js'

const G = 9.81
const SUS = CAR.suspension
const RAY = SUS.length + CAR.wheelRadius
export const IDLE = 1100
export const REDLINE = 8600
const GEAR_TOP = [74, 112, 150, 189, 228, 266, 312] // km/h at the redline in each gear
const RATIO = GEAR_TOP.map((k) => (REDLINE * Math.PI) / 30 / (k / 3.6)) // engine rad/s per m/s
const TORQUE = [[1000, 330], [2500, 440], [4500, 545], [6200, 580], [7600, 555], [8600, 480], [9200, 0]]

// surface ids come from the baked collider: 0 terrain, 1 sand, 2 road, 3 kerb/pit, 4 tyre stacks
export const ROAD = 2
export const KERB = 3
const isTarmac = (s) => s === ROAD || s === KERB

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)
const approach = (v, to, by) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by))
function torqueAt(rpm) {
  for (let i = 1; i < TORQUE.length; i++) {
    if (rpm <= TORQUE[i][0]) {
      const [r0, t0] = TORQUE[i - 1], [r1, t1] = TORQUE[i]
      return t0 + ((t1 - t0) * clamp(rpm - r0, 0, r1 - r0)) / (r1 - r0)
    }
  }
  return 0
}
// lateral tyre curve: peaks near 8 degrees of slip, then lets go gently
const tyre = (a) => Math.sin(1.5 * Math.atan(12 * a))

// Keys are all or nothing, so feed them in like a pair of hands: quick at parking speed,
// measured at 200, faster to straighten up than to wind on.
export const KEYS = { wind: 3.6, slow: 0.03, unwind: 2, gain: 3, max: 0.5 }
export function steerFromKeys(now, dir, speed, dt) {
  const wind = KEYS.wind / (1 + Math.abs(speed) * KEYS.slow)
  return approach(now, dir, dt * (dir === 0 || dir * now < 0 ? wind * KEYS.unwind : wind))
}
// Steering help: a light pull towards the way the road goes. Capped well below full lock, so it
// tidies up a straight but never takes a corner for you.
export function steerHelp(veh, heading, course, at) {
  if (veh.speed < 8) return 0
  const ahead = course.pts[(at + Math.round((4 + veh.speed * 0.3) / course.spacing)) % course.n]
  let e = Math.atan2(ahead.tx, ahead.tz) - heading - veh.slide
  e -= Math.PI * 2 * Math.round(e / (Math.PI * 2))
  return Math.abs(e) > 0.9 ? 0 : clamp(e * KEYS.gain - veh.body.angvel().y * 0.35, -KEYS.max, KEYS.max)
}

// radians at the front wheels on full lock, by speed in m/s. Above ~100 km/h the last bit of lock
// fades out, so the car leans into fast bends instead of darting.
export const lockAt = (speed) => Math.min(0.56, Math.atan((CAR.wheelBase * 15) / Math.max(4, speed * speed)) + 0.125 - 0.06 * clamp((speed - 28) / 34, 0, 1))
const MAX_SPIN = 1.5 // rad/s a knock may leave behind; brushing a wall should cost speed, not spin you round

export function createVehicle(RAPIER, world, body, { surfaceOf = () => ROAD } = {}) {
  body.setAdditionalMassProperties(CAR.mass, { x: 0, y: CAR.comY, z: 0 }, CAR.inertia, { x: 0, y: 0, z: 0, w: 1 }, true)
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
  const FIXED_ONLY = RAPIER.QueryFilterFlags.ONLY_FIXED | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS

  const v = {
    body,
    input: { throttle: 0, brake: 0, steer: 0, handbrake: false }, // steer: +1 = full left
    wheels: CAR.wheels.map(() => ({ comp: 0, load: 0, contact: false, surface: ROAD, slip: 0, spin: 0, angle: 0, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0 })),
    steer: 0, // smoothed input
    steerAngle: 0, // radians at the front wheels
    speed: 0, // m/s along the nose, signed
    slide: 0, // body slip angle, radians, + = moving to the left of the nose
    rpm: IDLE,
    gear: 1, // -1 = reverse
    shift: 0, // seconds of shift left
    grounded: true,
    onRoad: true, // at least two wheels on tarmac
    hold: false, // sitting on the grid: revs are free, the car stays put
    upY: 1,
    reset,
    step,
  }
  let reverse = false, yaw = 0 // yaw: spin at the last step, to tell a knock from driving

  function reset(p, heading) {
    body.setTranslation(p, true)
    body.setRotation({ x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) }, true)
    body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    v.steer = v.steerAngle = v.speed = v.slide = 0
    v.gear = 1
    v.rpm = IDLE
    reverse = false
    yaw = 0
    for (const w of v.wheels) w.comp = 0
  }

  function step(dt, T) {
    const spun = body.angvel()
    if (Math.abs(spun.y) > Math.max(MAX_SPIN, Math.abs(yaw) + 0.3)) body.setAngvel({ x: spun.x, y: Math.sign(spun.y) * Math.max(MAX_SPIN, Math.abs(yaw)), z: spun.z }, true)
    const p = body.translation(), q = body.rotation(), lv = body.linvel(), av = body.angvel(), com = body.worldCom()
    yaw = av.y
    // body axes: L = left (+x), U = up (+y), F = forward (+z)
    const Lx = 1 - 2 * (q.y * q.y + q.z * q.z), Ly = 2 * (q.x * q.y + q.w * q.z), Lz = 2 * (q.x * q.z - q.w * q.y)
    const Ux = 2 * (q.x * q.y - q.w * q.z), Uy = 1 - 2 * (q.x * q.x + q.z * q.z), Uz = 2 * (q.y * q.z + q.w * q.x)
    const Fx = 2 * (q.x * q.z + q.w * q.y), Fy = 2 * (q.y * q.z - q.w * q.x), Fz = 1 - 2 * (q.x * q.x + q.y * q.y)
    const fwd = lv.x * Fx + lv.y * Fy + lv.z * Fz
    const left = lv.x * Lx + lv.y * Ly + lv.z * Lz
    const speed = Math.abs(fwd)
    v.speed = fwd
    v.upY = Uy
    v.slide = Math.hypot(fwd, left) > 3 ? Math.atan2(left, Math.max(speed, 0.5)) : 0

    // ---- pedals: holding brake at a standstill selects reverse ----
    const I = v.input
    if (I.brake > 0.1 && I.throttle < 0.1 && fwd < 0.8 && !v.hold) reverse = true
    if (I.throttle > 0.1 && fwd > -0.8) reverse = false
    if (!I.brake && !I.throttle && fwd > -0.3) reverse = false
    const throttle = reverse ? I.brake : I.throttle
    const brake = reverse ? I.throttle : I.brake

    // ---- steering: full lock always means "as much as the tyres can use at this speed" ----
    const rate = (Math.abs(I.steer) > Math.abs(v.steer) || I.steer * v.steer < 0 ? 5.2 : 7.5) * T.steerSpeed / (1 + speed * 0.012)
    v.steer = approach(v.steer, clamp(I.steer, -1, 1), rate * dt)
    const lock = lockAt(speed)
    const follow = fwd > 0 && Math.hypot(fwd, left) > 5 ? clamp(v.slide * T.counterSteer, -0.5, 0.5) : 0
    v.steerAngle = clamp(v.steer * lock + follow, -0.62, 0.62)

    // ---- gearbox ----
    if (reverse) {
      v.gear = -1
    } else {
      if (v.gear < 1) v.gear = 1
      if (v.shift > 0) v.shift -= dt
      else {
        const g = v.gear - 1, at = (i) => (RATIO[i] * speed * 30) / Math.PI
        if (g < 6 && at(g) > 8250) { v.gear++; v.shift = 0.1 }
        else if (g > 0 && at(g - 1) < (throttle > 0.6 ? 7100 : 5600)) { v.gear--; v.shift = 0.06 }
      }
    }
    const ratio = RATIO[Math.max(0, v.gear - 1)]
    const wheelRpm = (ratio * speed * 30) / Math.PI
    const launch = IDLE + throttle * (v.hold ? 6500 : 4200) // the clutch slips until the wheels catch up
    const wantRpm = clamp(Math.max(wheelRpm, wheelRpm < launch ? launch : IDLE), IDLE, REDLINE + 150)
    v.rpm += (wantRpm - v.rpm) * Math.min(1, dt * 18)
    let drive = 0
    if (v.shift <= 0 && throttle > 0.01 && !v.hold) {
      drive = torqueAt(Math.max(wheelRpm, launch * 0.8)) * ratio * 0.9 * throttle * T.power
      if (reverse) drive = speed > 14 ? 0 : -drive * 0.45
    }
    const coast = throttle < 0.05 && speed > 2 ? -Math.sign(fwd) * (250 + wheelRpm * 0.09) : 0

    // ---- suspension ----
    let contacts = 0, tarmac = 0
    for (let i = 0; i < 4; i++) {
      const c = CAR.wheels[i], w = v.wheels[i]
      const ox = p.x + Lx * c.x + Ux * c.y + Fx * c.z, oy = p.y + Ly * c.x + Uy * c.y + Fy * c.z, oz = p.z + Lz * c.x + Uz * c.y + Fz * c.z
      ray.origin.x = ox; ray.origin.y = oy; ray.origin.z = oz
      ray.dir.x = -Ux; ray.dir.y = -Uy; ray.dir.z = -Uz
      const hit = world.castRayAndGetNormal(ray, RAY, true, FIXED_ONLY, undefined, undefined, body)
      if (!hit || Uy < 0.1) { w.contact = false; w.load = 0; w.comp = Math.max(0, w.comp - dt * 1.5); w.slip = 0; continue }
      const d = hit.timeOfImpact
      let { x: nx, y: ny, z: nz } = hit.normal
      if (nx * Ux + ny * Uy + nz * Uz < 0) { nx = -nx; ny = -ny; nz = -nz }
      if (nx * Ux + ny * Uy + nz * Uz < 0.5) { nx = Ux; ny = Uy; nz = Uz } // clipped a wall edge: ignore its angle
      w.contact = true
      w.comp = RAY - d
      w.x = ox - Ux * d; w.y = oy - Uy * d; w.z = oz - Uz * d
      w.nx = nx; w.ny = ny; w.nz = nz
      w.surface = surfaceOf(hit)
      contacts++
      if (isTarmac(w.surface)) tarmac++
    }
    v.grounded = contacts > 0
    v.onRoad = tarmac >= 2 || contacts === 0

    const push = (fx, fy, fz, w) => body.applyImpulseAtPoint({ x: fx * dt, y: fy * dt, z: fz * dt }, w, true)
    const share = CAR.mass / 4
    const aero = 1.15 * T.downforce * speed * speed
    for (let i = 0; i < 4; i++) {
      const w = v.wheels[i], front = CAR.wheels[i].front
      if (!w.contact) { w.spin += (fwd / CAR.wheelRadius) * dt; continue }
      const { nx, ny, nz } = w
      const rx = w.x - com.x, ry = w.y - com.y, rz = w.z - com.z
      const vx = lv.x + av.y * rz - av.z * ry, vy = lv.y + av.z * rx - av.x * rz, vz = lv.z + av.x * ry - av.y * rx
      const other = v.wheels[i ^ 1]
      const roll = SUS.antiRoll * (w.comp - (other.contact ? other.comp : 0))
      const bump = Math.max(0, w.comp - SUS.travel) * SUS.stiffness * 5
      w.load = clamp(SUS.stiffness * w.comp + bump + roll - SUS.damping * (vx * nx + vy * ny + vz * nz), 0, share * G * 6)

      // wheel axes on the ground plane
      const a = front ? v.steerAngle : 0, ca = Math.cos(a), sa = Math.sin(a)
      let hx = Fx * ca + Lx * sa, hy = Fy * ca + Ly * sa, hz = Fz * ca + Lz * sa
      const hn = hx * nx + hy * ny + hz * nz
      hx -= nx * hn; hy -= ny * hn; hz -= nz * hn
      const hl = Math.hypot(hx, hy, hz) || 1
      hx /= hl; hy /= hl; hz /= hl
      const sx = ny * hz - nz * hy, sy = nz * hx - nx * hz, sz = nx * hy - ny * hx // = left
      const vlong = vx * hx + vy * hy + vz * hz, vlat = vx * sx + vy * sy + vz * sz

      const dirt = !isTarmac(w.surface)
      let mu = (front ? T.gripFront : T.gripRear) * (dirt ? T.dirtGrip : 1)
      const hand = I.handbrake && !front
      const max = mu * (w.load + aero / 6) // most of the aero is pure grip, the rest presses the car down below
      const slipAngle = Math.atan2(vlat, Math.max(Math.abs(vlong), 2.5))
      let flat = -max * tyre(slipAngle) * (hand ? T.driftGrip : 1)
      const catchLat = (Math.abs(vlat) * share) / dt * 0.7 // never push back harder than it takes to stop the slip
      flat = clamp(flat, -catchLat, catchLat)

      let flong = 0, spinUp = 0
      if (!front) {
        const want = drive / 2 + coast / 2
        const room = Math.sqrt(Math.max(0, max * max - flat * flat))
        const limit = max + (room * 0.96 - max) * T.traction
        flong = clamp(want, -limit, limit)
        spinUp = Math.max(0, Math.abs(want) - limit) / (max + 1)
      }
      if (brake > 0.01 || hand) {
        const force = brake * T.brakes * CAR.mass * G * (front ? 0.78 : 0.5) + (hand ? max * 0.55 : 0)
        const stop = (Math.abs(vlong) * share) / dt
        flong = -Math.sign(vlong) * Math.min(force, max * 0.96, stop)
      }
      if (dirt) flong -= clamp(vlong * 90, -1, 1) * w.load * 0.09 + vlong * w.load * 0.0045 // sand drags
      // friction circle: what you spend on power or braking you lose in the corner
      const used = clamp(Math.abs(flong) / (max + 1), 0, 1)
      flat *= Math.max(0.42, Math.sqrt(1 - used * used * 0.9))

      push(hx * flong + sx * flat + nx * w.load, hy * flong + sy * flat + ny * w.load, hz * flong + sz * flat + nz * w.load, w)
      w.angle = a
      w.slip = clamp(Math.max(Math.abs(slipAngle) * Math.min(1, speed / 8) * 3.2 - 0.42, spinUp * 0.6, hand && speed > 3 ? 0.7 : 0), 0, 1)
      w.spin += ((hand ? 0 : vlong) / CAR.wheelRadius + spinUp * 25) * dt
    }

    // ---- aero and whole-car assists ----
    const drag = dragCoef(T) * Math.hypot(lv.x, lv.y, lv.z)
    const roll = 0.012 * CAR.mass * G * clamp(fwd, -1, 1)
    body.applyImpulse({
      x: (-lv.x * drag - Fx * roll) * dt,
      y: -lv.y * drag * dt - (contacts ? aero * dt * 0.35 : 0),
      z: (-lv.z * drag - Fz * roll) * dt,
    }, true)
    if (contacts) {
      // damp the rotation, and once it is really sideways ease the nose back towards where it's going
      const go = clamp(Math.hypot(fwd, left) / 12, 0, 1)
      const spinning = Math.abs(v.slide) > 0.14 ? (I.handbrake ? 1.4 : 4) : 0.4 + speed * 0.05
      const align = I.handbrake || fwd < 0 ? 0 : clamp(v.slide, -0.9, 0.9) * 9
      const k = (align - av.y * spinning) * CAR.inertia.y * T.stability * go
      body.applyTorqueImpulse({ x: 0, y: k * dt, z: 0 }, true)
    } else {
      // in the air: level out instead of tumbling
      body.applyTorqueImpulse({ x: (-av.x * 2600 + Uz * -2600) * dt, y: -av.y * 1500 * dt, z: (-av.z * 900 + Ux * 900) * dt }, true)
    }
  }
  return v
}
// drag chosen so ~560 hp runs out of push at the tuned top speed
const dragCoef = (T) => (330000 * T.power) / Math.pow(T.topSpeed / 3.6, 3)
