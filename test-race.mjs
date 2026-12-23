// Runs a full AI race on the real baked Laguna Seca, headless.
//   node test-race.mjs            everything, scenarios in parallel
//   node test-race.mjs solo|keys|easy|medium|hard
import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import RAPIER from '@dimforge/rapier3d-compat'
import { createVehicle, steerFromKeys, steerHelp } from './src/game/vehicle.js'
import { parseCollider, surfaceLookup } from './src/game/trackCollider.js'
import { buildCourse } from './src/game/course.js'
import { createRace, DIFFICULTY } from './src/game/race.js'
import { LAGUNA } from './src/game/courseData.js'
import { CAR, TUNING } from './src/game/config.js'

const only = process.argv[2]
if (!only) {
  const codes = await Promise.all(['solo', 'keys', ...Object.keys(DIFFICULTY)].map((k) => new Promise((r) =>
    spawn(process.execPath, [process.argv[1], k], { stdio: 'inherit' }).on('exit', r))))
  console.log(codes.some(Boolean) ? '\nFAILED' : '\nALL PASS')
  process.exit(codes.some(Boolean) ? 1 : 0)
}
await RAPIER.init()
const DT = 1 / 120
let failed = 0
const check = (name, ok, info) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  (${info})`) }
const file = readFileSync('public/models/laguna-collider.bin')
const track = parseCollider(file.buffer.slice(file.byteOffset, file.byteOffset + file.length))
const course = buildCourse(LAGUNA, { name: 'Laguna Seca' })
if (only === 'solo') check('lap is the real length', Math.abs(course.length - 3602) < 20, `${course.length.toFixed(0)} m`)

function session(cars, opts, seconds, driver) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = DT
  world.createCollider(RAPIER.ColliderDesc.trimesh(track.verts, track.indices, 144).setFriction(0.2))
  const race = createRace(course), stats = { resets: 0, off: 0, minY: 1e9, laps: [] }
  for (let i = 0; i < cars; i++) {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCanSleep(false).setCcdEnabled(true))
    world.createCollider(RAPIER.ColliderDesc.cuboid(...CAR.half).setTranslation(0, CAR.colliderY, 0).setDensity(0).setFriction(0.2).setRestitution(0.15), body)
    const veh = createVehicle(RAPIER, world, body, { surfaceOf: surfaceLookup(track.surface) })
    race.add({ id: i, name: 'CAR ' + i, veh, skill: 1 - i * 0.012, isPlayer: !!driver })
  }
  const back = race.putBack
  world.step()
  race.onLap = (car, l) => stats.laps.push([car.id, +l.time.toFixed(2), l.valid])
  race.start(opts)
  race.green()
  const heat = new Map()
  let t0 = performance.now(), steps = 0
  for (let t = 0; t < seconds && !race.cars.every((c) => c.finished); t += DT) {
    const before = race.cars.map((c) => c.total)
    driver?.(race.cars[0])
    race.step(DT, TUNING); world.step(); steps++
    race.cars.forEach((c, i) => {
      if (Math.abs(c.total - before[i]) > 4 || (c.veh.speed === 0 && t > 1)) { stats.resets++; const k = Math.round(c.loc.s / 20) * 20; heat.set('reset@' + k, (heat.get('reset@' + k) || 0) + 1) }
      if (c.loc.over > 1.5) { stats.off += DT; const k = 'off@' + Math.round(c.loc.s / 50) * 50; heat.set(k, (heat.get(k) || 0) + DT) }
      if (!Number.isFinite(c.pos.x)) throw new Error('NaN position')
    })
  }
  stats.ms = (performance.now() - t0) / steps
  stats.heat = [...heat].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => k + ':' + v.toFixed(1)).join(' ')
  return { race, stats }
}

if (only === 'solo') {
  const { race, stats } = session(1, { mode: 'race', laps: 2, pace: 0.97 }, 300)
  check('one AI car laps cleanly', race.cars[0].finished && stats.resets === 0 && stats.off < 4, `laps ${stats.laps.map((l) => l[1]).join(', ')} s, off ${stats.off.toFixed(1)} s, resets ${stats.resets} ${stats.heat}`)
}
// A clumsy person on arrow keys: 0.22 s behind the action, everything on or off.
if (only === 'keys') {
  const seen = []
  let steer = 0
  const { stats } = session(1, { mode: 'race', laps: 2 }, 330, (c) => {
    if (!c.loc) return
    const v = Math.max(4, c.veh.speed), at = (m) => course.pts[(c.loc.index + Math.round(m / course.spacing)) % course.n], p = at(6 + v * 0.42)
    let e = Math.atan2(p.x - p.tz * p.line - c.pos.x, p.z + p.tx * p.line - c.pos.z) - c.heading - c.veh.slide * 0.6
    e -= Math.PI * 2 * Math.round(e / (Math.PI * 2))
    e -= c.veh.body.angvel().y * 0.1
    let brake = false
    for (let m = 0; m < v * 3.2 && !brake; m += 8) brake = v * v - (at(m).speed * 0.85) ** 2 > 18 * Math.max(1, m)
    seen.push([e > 0.05 ? 1 : e < -0.05 ? -1 : 0, brake, v > at(4).speed * 0.85])
    const [dir, B, lift] = seen.length > 0.22 / DT ? seen.shift() : seen[0]
    steer = steerFromKeys(steer, dir, c.veh.speed, DT)
    Object.assign(c.veh.input, { throttle: B || lift ? 0 : 1, brake: B ? 1 : 0, steer: Math.max(-1, Math.min(1, steer + TUNING.steerHelp * steerHelp(c.veh, c.heading, course, c.loc.index))) })
  })
  check('a clumsy keyboard driver stays on the road', stats.laps.length === 2 && stats.off < 5, `laps ${stats.laps.map((l) => l[1]).join(', ')} s, off ${stats.off.toFixed(1)} s ${stats.heat}`)
}
for (const [k, d] of Object.entries(DIFFICULTY).filter(([k]) => k === only)) {
  const { race, stats } = session(6, { mode: 'race', laps: 2, pace: d.pace }, 330)
  const done = race.cars.filter((c) => c.finished).length
  check(`${k}: six cars finish a race`, done === 6 && stats.resets <= 2, `${done}/6, best ${Math.min(...race.cars.map((c) => c.bestLap ?? 999)).toFixed(1)} s, resets ${stats.resets}, off ${stats.off.toFixed(0)} s, ${stats.ms.toFixed(2)} ms/step ${stats.heat}`)
}
process.exit(failed ? 1 : 0)
