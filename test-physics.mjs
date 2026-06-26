// Headless verification of the GTA-arcade handling.
// Imports the REAL game config so this can never silently drift from src/game/config.js.
import RAPIER from '@dimforge/rapier3d-compat'
import { TUNING as T, CAR as CARCFG } from './src/game/config.js'

const CAR = { half: CARCFG.half, mass: CARCFG.mass, comY: CARCFG.comOffsetY, wheelRadius: CARCFG.wheelRadius }
const W = CARCFG.wheels
const dt = 1 / 60
await RAPIER.init()
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); world.timestep = dt
const ground = world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
world.createCollider(RAPIER.ColliderDesc.cuboid(400, 1, 400).setTranslation(0, -1, 0).setFriction(1), ground)
const chassis = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 1.2, 0).setLinearDamping(T.linearDamp).setAngularDamping(T.angularDamp).setCanSleep(false))
world.createCollider(RAPIER.ColliderDesc.cuboid(...CAR.half).setDensity(0).setFriction(0.5), chassis)
const m = CAR.mass, bw = CAR.half[0] * 2, bh = CAR.half[1] * 2, bd = CAR.half[2] * 2
chassis.setAdditionalMassProperties(m, { x: 0, y: CAR.comY, z: 0 }, { x: m / 12 * (bh * bh + bd * bd), y: m / 12 * (bw * bw + bd * bd), z: m / 12 * (bw * bw + bh * bh) }, { x: 0, y: 0, z: 0, w: 1 }, true)
const vc = world.createVehicleController(chassis)
for (const w of W) vc.addWheel({ x: w.x, y: w.y, z: w.z }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, T.suspensionRest, CAR.wheelRadius)
for (let i = 0; i < 4; i++) {
  vc.setWheelSuspensionStiffness(i, T.suspensionStiffness); vc.setWheelMaxSuspensionTravel(i, T.suspensionTravel)
  vc.setWheelSuspensionCompression(i, T.suspensionDamp); vc.setWheelSuspensionRelaxation(i, T.suspensionDamp)
  vc.setWheelSideFrictionStiffness(i, 1.8)
}
const up = () => { const q = chassis.rotation(); return +(1 - 2 * (q.x * q.x + q.z * q.z)).toFixed(3) }
const axes = () => {
  const q = chassis.rotation()
  return { ax: 2 * (q.x * q.z + q.w * q.y), az: 1 - 2 * (q.x * q.x + q.y * q.y), rx: 1 - 2 * (q.y * q.y + q.z * q.z), rz: 2 * (q.x * q.z - q.y * q.w) }
}
const fwdSpeed = () => { const v = chassis.linvel(), a = axes(); return (v.x * a.ax + v.z * a.az) * 3.6 }
const slipAmt = () => { const v = chassis.linvel(), a = axes(); const fwd = v.x * a.ax + v.z * a.az; const lat = v.x * a.rx + v.z * a.rz; return Math.min(1, Math.abs(lat) / (Math.abs(fwd) + 6)) }
let throttle = 0
let t0to100 = null
function phase(label, sec, { gas = false, brake = false, steer = 0, counter = false, handbrake = false } = {}, clock = { t: 0 }) {
  let minUp = 1, maxY = 0, maxSlip = 0, minSpeedInCorner = 999, pt = 0, maxYaw = 0, minFwd = 999
  for (let s = 0; s < Math.round(sec / dt); s++) {
    pt += dt
    const spd = Math.abs(fwdSpeed())
    const slip = slipAmt()
    // driver model: flick in for 0.6s, then countersteer against the yaw to hold the slide
    const steerNow = counter ? (pt < 0.6 ? T.maxSteer : Math.max(-T.maxSteer, Math.min(T.maxSteer, -chassis.angvel().y * 0.45))) : steer
    throttle += ((gas ? 1 : 0) - throttle) * Math.min(1, dt * T.throttleRate)
    const eng = throttle > 0.01 ? T.engineForce * throttle * Math.max(0, 1 - spd / T.topSpeed) : 0
    const coasting = !gas && !brake && spd > 1
    for (let i = 0; i < 4; i++) {
      vc.setWheelEngineForce(i, W[i].drive ? eng : 0)
      vc.setWheelBrake(i, brake ? T.brakeForce : handbrake && !W[i].front ? 2 : coasting ? T.engineBrake : 0)
      if (W[i].front) {
        const sf = Math.min(1, spd / T.topSpeed)
        const cap = T.maxSteer + (T.highSpeedSteer - T.maxSteer) * sf
        vc.setWheelSteering(i, Math.sign(steerNow) * Math.min(Math.abs(steerNow), cap))
      }
      let g = W[i].front ? T.gripFront : T.gripRear
      if (!W[i].front) {
        g -= T.slipFalloff * slip
        const ss = Math.max(0, Math.min(1, (spd - 25) / 60))
        g -= T.powerSlide * throttle * (Math.abs(steerNow) / T.maxSteer) * ss
        if (handbrake) g = T.driftGrip
      }
      vc.setWheelFrictionSlip(i, Math.max(0.5, g))
    }
    if (slip > 0.2 || handbrake) {
      const da = handbrake ? T.driftAssist * 0.5 : T.driftAssist
      chassis.applyTorqueImpulse({ x: 0, y: -chassis.angvel().y * da * CAR.mass * dt * 10, z: 0 }, true)
    }
    vc.updateVehicle(dt); world.step()
    clock.t += dt
    if (t0to100 == null && spd >= 100) t0to100 = clock.t
    minUp = Math.min(minUp, up()); maxY = Math.max(maxY, chassis.translation().y)
    maxSlip = Math.max(maxSlip, slip); if (steer !== 0 || handbrake) minSpeedInCorner = Math.min(minSpeedInCorner, spd)
    maxYaw = Math.max(maxYaw, Math.abs(chassis.angvel().y)); if (spd > 5) minFwd = Math.min(minFwd, spd)
  }
  console.log(`${label.padEnd(20)} speed=${fwdSpeed().toFixed(0).padStart(4)}km/h up=${up()} maxSlip=${maxSlip.toFixed(2)} | worst-up=${minUp.toFixed(3)} peak-y=${maxY.toFixed(2)}${minSpeedInCorner < 999 ? ' minCornerSpd=' + minSpeedInCorner.toFixed(0) : ''}`)
  return { minUp, maxY, maxSlip, minSpeedInCorner, maxYaw, minFwd }
}
console.log('--- GTA-arcade handling ---')
const clock = { t: 0 }
phase('settle', 1.2, {}, clock)
phase('full throttle 6s', 6, { gas: true }, clock)
const c0 = Math.abs(fwdSpeed())
phase('coast 4s (lift off)', 4, {}, clock)
const c1 = Math.abs(fwdSpeed())
const turn = phase('hard cornering', 3, { gas: true, steer: 0.3 }, clock)
const hb = phase('handbrake tap', 1, { gas: true, steer: 0.15, handbrake: true }, clock)
const brake = phase('hard brake', 1.5, { brake: true }, clock)
console.log(`\n0-100 km/h: ${t0to100 ? t0to100.toFixed(1) + 's' : 'n/a'}`)
console.log(`coast (lift off): ${c0.toFixed(0)} -> ${c1.toFixed(0)} km/h over 4s ${c1 > c0 * 0.6 ? '✅ rolls' : '❌ stops too fast'}`)
console.log('brake planted:', brake.minUp > 0.95 && brake.maxY < 1.0 ? 'PASS ✅' : 'FAIL ❌')
console.log('cornering controllable (holds a line, no spin):',
  turn.minUp > 0.95 && turn.minSpeedInCorner > 30 && turn.maxSlip < 0.6 ? 'PASS ✅' : 'FAIL ❌ (minSpd ' + turn.minSpeedInCorner.toFixed(0) + ', maxSlip ' + turn.maxSlip.toFixed(2) + ')')
console.log('handbrake drift smooth (slides, keeps speed, no spin-out):',
  hb.minFwd > 25 && hb.minUp > 0.9 && hb.maxYaw < 3 ? 'PASS ✅' : 'FAIL ❌ (maxYaw ' + hb.maxYaw.toFixed(2) + ', minFwd ' + hb.minFwd.toFixed(0) + ')')
process.exit(0)
