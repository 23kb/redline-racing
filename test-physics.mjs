// Headless checks of the real car (src/game/vehicle.js) on flat ground. node test-physics.mjs
import RAPIER from '@dimforge/rapier3d-compat'
import { createVehicle, steerFromKeys, REDLINE } from './src/game/vehicle.js'
import { CAR, TUNING, RIDE_HEIGHT } from './src/game/config.js'

await RAPIER.init()
const DT = 1 / 120
let failed = 0
const check = (name, ok, info) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  (${info})`) }

function car(surface = 2) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = DT
  world.createCollider(RAPIER.ColliderDesc.cuboid(4000, 1, 4000).setTranslation(0, -1, 0))
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, RIDE_HEIGHT, 0).setCanSleep(false))
  world.createCollider(RAPIER.ColliderDesc.cuboid(...CAR.half).setTranslation(0, CAR.colliderY, 0).setDensity(0), body)
  world.step()
  const veh = createVehicle(RAPIER, world, body, { surfaceOf: () => surface })
  const run = (sec, input, each) => {
    for (let i = 0; i < sec / DT; i++) {
      Object.assign(veh.input, { throttle: 0, brake: 0, steer: 0, handbrake: false }, typeof input === 'function' ? input(veh) : input)
      veh.step(DT, TUNING); world.step()
      if (each?.(veh, i * DT) === false) return i * DT
    }
    return sec
  }
  return { veh, body, run }
}
const kmh = (v) => v.speed * 3.6

{ const c = car(); c.run(2, {}); const y = c.body.translation().y; check('sits still at ride height', Math.abs(y - RIDE_HEIGHT) < 0.02 && Math.abs(c.veh.speed) < 0.02, `y ${y.toFixed(3)} vs ${RIDE_HEIGHT.toFixed(3)}`) }
{
  const c = car(); let t100, t200, minUp = 1, over = 0
  c.run(45, { throttle: 1 }, (v, t) => { if (!t100 && kmh(v) > 100) t100 = t; if (!t200 && kmh(v) > 200) t200 = t; minUp = Math.min(minUp, v.upY); over = Math.max(over, v.rpm) })
  check('0-100 km/h is supercar quick', t100 > 2.6 && t100 < 4.2, `${t100?.toFixed(2)} s`)
  check('0-200 km/h', t200 > 8 && t200 < 13, `${t200?.toFixed(2)} s`)
  check('top speed near the tuned value', Math.abs(kmh(c.veh) - TUNING.topSpeed) < 20, `${kmh(c.veh).toFixed(0)} km/h, gear ${c.veh.gear}`)
  check('no wheelie, no over-rev', minUp > 0.995 && over < REDLINE + 160, `up ${minUp.toFixed(4)}, rpm ${over.toFixed(0)}`)
}
{
  const c = car(); c.run(20, { throttle: 1 }, (v) => kmh(v) < 100); const z0 = c.body.translation().z; let up = 1
  const t = c.run(8, { brake: 1 }, (v) => { up = Math.min(up, v.upY); return kmh(v) > 1 }); const d = c.body.translation().z - z0
  check('100-0 km/h stops hard but believably', d > 22 && d < 40, `${d.toFixed(1)} m in ${t.toFixed(2)} s`)
  check('stays planted under braking', up > 0.995, `up ${up.toFixed(4)}`)
}
for (const [label, sp] of [['slow', 60], ['medium', 120], ['fast', 200]]) {
  const c = car(); c.run(30, { throttle: 1 }, (v) => kmh(v) < sp)
  let slide = 0, g = 0, n = 0, up = 1
  c.run(4, (v) => ({ steer: 1, throttle: kmh(v) < sp ? 0.7 : 0.05 }), (v, t) => { slide = Math.max(slide, Math.abs(v.slide)); up = Math.min(up, v.upY); if (t > 1.5) { g += Math.abs(c.body.angvel().y * v.speed) / 9.81; n++ } })
  check(`full lock at ${sp} km/h holds a line`, slide < 0.35 && up > 0.97 && g / n > 1.1, `${(g / n).toFixed(2)} g, slip ${(slide * 57.3).toFixed(0)} deg`)
}
{
  const c = car(); c.run(30, { throttle: 1 }, (v) => kmh(v) < 90); let slide = 0
  c.run(0.8, { steer: 1, handbrake: true }, (v) => { slide = Math.max(slide, Math.abs(v.slide)) }); const sp = kmh(c.veh)
  c.run(2.5, { throttle: 0.4 }); check('handbrake swings the tail, then it recovers', slide > 0.35 && Math.abs(c.veh.slide) < 0.15 && kmh(c.veh) > 25, `slip ${(slide * 57.3).toFixed(0)} deg, ${sp.toFixed(0)} km/h mid-slide, settles at ${(c.veh.slide * 57.3).toFixed(0)} deg`)
}
{
  const c = car(); c.run(30, { throttle: 1 }, (v) => kmh(v) < 200); const x0 = c.body.translation().x; let k = 0, t = 0
  c.run(2.5, (v) => ({ throttle: 0.5, steer: (k = steerFromKeys(k, (t += DT) < 0.3 ? 1 : 0, v.speed, DT)) })); const m = Math.abs(c.body.translation().x - x0)
  check('a quick steering tap at 200 km/h is a lane change, not a dart', m > 3 && m < 8, `${m.toFixed(1)} m sideways`)
}
{
  const c = car(); c.run(30, { throttle: 1 }, (v) => kmh(v) < 160); c.body.setAngvel({ x: 0, y: 5, z: 0 }, true); let slide = 0
  c.run(2, { throttle: 0.5 }, (v) => { slide = Math.max(slide, Math.abs(v.slide)) })
  check('a knock at 160 km/h does not spin the car', slide < 0.5 && Math.abs(c.veh.slide) < 0.1, `slip ${(slide * 57.3).toFixed(0)} deg, settles at ${(c.veh.slide * 57.3).toFixed(0)}`)
}
{ const c = car(); c.run(3, { brake: 1 }); check('holding brake reverses', kmh(c.veh) < -10, `${kmh(c.veh).toFixed(0)} km/h`) ; c.run(3, { throttle: 1 }); check('throttle drives off again', kmh(c.veh) > 20, `${kmh(c.veh).toFixed(0)} km/h`) }
{ const a = car(2), b = car(1); for (const c of [a, b]) c.run(4, { throttle: 1 }); check('sand is much slower', kmh(b.veh) < kmh(a.veh) * 0.7, `${kmh(b.veh).toFixed(0)} vs ${kmh(a.veh).toFixed(0)} km/h`) }
console.log(failed ? `\n${failed} FAILED` : '\nALL PASS')
process.exit(failed ? 1 : 0)
