// One driving session: who is on track, where they are, laps, timing, order and results.
// Pure logic. The React layer hands in vehicles and calls step() before every physics tick;
// test-race.mjs does the same headless.
import { locate, sample, gridSlot } from './course.js'
import { driveAI } from './ai.js'
import { RIDE_HEIGHT } from './config.js'

export const DIFFICULTY = {
  easy: { label: 'Easy', pace: 0.77 },
  medium: { label: 'Medium', pace: 0.86 },
  hard: { label: 'Hard', pace: 0.96 },
}
const CUT_LIMIT = 45 // metres of progress made well off the road before a lap stops counting

export function createRace(course) {
  const race = {
    course,
    cars: [],
    mode: 'race', // 'race' | 'trial' | 'attract'
    laps: 3,
    pace: DIFFICULTY.medium.pace,
    live: false, // false = held on the brakes
    time: 0, // seconds of simulated racing since the green light
    onLap: () => {},
    onFinish: () => {},
    add, start, green, step, putBack,
  }

  function add(car) {
    Object.assign(car, { loc: { index: 0, offset: 0, s: 0 }, pos: { x: 0, y: 0, z: 0 }, heading: 0, ai: { lane: 0, skill: car.skill ?? 1, stuck: 0 } })
    race.cars.push(car)
    clear(car)
  }
  function clear(car) {
    Object.assign(car, { total: 0, lapsDone: 0, lapStart: 0, lapTime: 0, lastLap: null, bestLap: null, finished: false, finishTime: null, place: 1, cut: 0, wrongWay: 0, trace: [], bestTrace: car.bestTrace ?? null, delta: null })
    car.ai.lane = 0
    car.ai.stuck = 0
  }

  // Line everyone up. In a race the player starts at the back; a time trial gets a run-up.
  function start({ mode, laps = 3, pace = DIFFICULTY.medium.pace }) {
    Object.assign(race, { mode, laps, pace, live: mode === 'attract', time: 0 })
    const order = [...race.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0) || (b.skill ?? 1) - (a.skill ?? 1))
    order.forEach((car, i) => {
      clear(car)
      let slot
      if (mode === 'attract') slot = place(course.length * 0.93 - i * 17, course.pts[0].line)
      else if (mode === 'trial') slot = place(course.length - 75, 0)
      else slot = gridSlot(course, i)
      put(car, slot)
      car.total = car.loc.s - course.length // negative until the line is crossed
      car.place = i + 1
    })
  }
  function green() { race.live = true }

  const place = (s, offset) => {
    const p = sample(course, s)
    return { x: p.x - p.tz * offset, y: p.y, z: p.z + p.tx * offset, heading: p.heading }
  }
  function put(car, slot) {
    car.veh.reset({ x: slot.x, y: slot.y + RIDE_HEIGHT + 0.03, z: slot.z }, slot.heading)
    Object.assign(car.pos, { x: slot.x, y: slot.y + RIDE_HEIGHT, z: slot.z })
    car.heading = slot.heading
    locate(course, slot.x, slot.z, -1, car.loc)
  }

  // Back on the road where you left it, facing the right way, clear of other cars.
  function putBack(car) {
    let s = car.loc.s, offset = course.pts[car.loc.index].line * 0.5
    for (let tries = 0; tries < 6; tries++) {
      const busy = race.cars.some((o) => o !== car && Math.abs(o.loc.s - s) < 6 && Math.abs(o.loc.offset - offset) < 2.3)
      if (!busy) break
      s -= 7
    }
    const total = car.total + (s - car.loc.s)
    put(car, place((s + course.length) % course.length, offset))
    car.total = total
    car.ai.stuck = 0
  }

  // the Setup panel only ever changes the player's car
  function step(dt, tuning, aiTuning = tuning) {
    if (race.live) race.time += dt
    const player = race.cars.find((c) => c.isPlayer)
    for (const car of race.cars) {
      const b = car.veh.body, p = b.translation(), q = b.rotation(), I = car.veh.input
      car.pos.x = p.x; car.pos.y = p.y; car.pos.z = p.z
      car.heading = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y))
      const prev = car.loc.s
      locate(course, p.x, p.z, car.loc.index, car.loc)
      let ds = car.loc.s - prev
      if (ds > course.length / 2) ds -= course.length
      if (ds < -course.length / 2) ds += course.length
      car.total += ds
      if (race.live) progress(car, ds, dt)

      if (!race.live) {
        // on the grid: revs are fine, moving isn't
        if (!car.isPlayer) I.throttle = 0.35 + 0.3 * Math.sin(performance.now() / 260 + car.id * 2)
        I.brake = 1
        I.steer = 0
        I.handbrake = true
        car.veh.hold = true
      } else {
        car.veh.hold = false
        if (!car.isPlayer || car.finished || race.mode === 'attract') {
          let pace = race.pace * car.ai.skill
          if (car.finished) pace *= 0.6
          else if (player && race.mode === 'race' && race.pace < 0.95) {
            // keep it a race: ease off when far ahead of the player, push a little when behind
            pace *= 1 - Math.max(-0.03, Math.min(0.06, (car.total - player.total - 25) / 4500))
          }
          driveAI(car, race.cars, course, dt, pace)
          rescue(car, dt)
        }
      }
      // out of the world or on its roof: tow it back
      if (p.y < course.pts[car.loc.index].y - 12 || (car.veh.upY < 0.15 && Math.abs(car.veh.speed) < 2)) putBack(car)
      car.veh.step(dt, car.isPlayer ? tuning : aiTuning)
    }
    order()
  }

  function rescue(car, dt) {
    const lost = Math.abs(car.veh.speed) < 1.5 || car.loc.over > 14
    car.ai.stuck = lost ? car.ai.stuck + dt : 0
    if (car.ai.stuck > 2.5) putBack(car)
  }

  function progress(car, ds, dt) {
    car.wrongWay = ds < -0.02 && car.veh.speed > 3 ? car.wrongWay + dt : 0
    if (car.loc.over > 2.5 && ds > 0) car.cut += ds
    const lapStarted = race.mode === 'race' ? true : car.total >= 0
    car.lapTime = lapStarted ? race.time - car.lapStart : 0

    // remember this lap, one row every ~4 m: the ghost and the live delta both read it
    if (car.isPlayer && lapStarted) {
      const row = car.trace[car.trace.length - 1]
      const inLap = car.total - car.lapsDone * course.length
      if (inLap >= 0 && (!row || inLap - row[1] > 4)) {
        const p = car.pos, q = car.veh.body.rotation()
        car.trace.push([car.lapTime, inLap, p.x, p.y, p.z, q.x, q.y, q.z, q.w])
        car.delta = deltaTo(car.bestTrace, inLap, car.lapTime)
      }
    }

    if (race.mode !== 'race' && ds > 0 && car.total >= 0 && car.total - ds < 0) {
      car.lapStart = race.time - car.total / Math.max(1, car.veh.speed) // rolling start: clock runs from the line
      car.cut = 0
      car.trace = []
    }
    if (car.total >= (car.lapsDone + 1) * course.length && !car.finished) {
      const extra = car.total - (car.lapsDone + 1) * course.length
      const at = race.time - extra / Math.max(1, car.veh.speed)
      const lap = at - car.lapStart
      const valid = car.cut < CUT_LIMIT
      const trace = car.trace
      car.lapsDone++
      car.lastLap = lap
      if (valid && (car.bestLap == null || lap < car.bestLap)) car.bestLap = lap
      car.lapStart = at
      car.trace = []
      car.cut = 0
      if (race.mode === 'race' && car.lapsDone >= race.laps) {
        car.finished = true
        car.finishTime = at
      }
      race.onLap(car, { time: lap, valid, trace, lap: car.lapsDone })
      if (car.finished && car.isPlayer) { order(); race.onFinish(results()) }
    }
  }

  function order() {
    const list = [...race.cars].sort((a, b) =>
      a.finished && b.finished ? a.finishTime - b.finishTime : a.finished !== b.finished ? (a.finished ? -1 : 1) : b.total - a.total)
    list.forEach((c, i) => { c.place = i + 1 })
    race.order = list
  }

  // Cars still running when the player finishes get an estimated time from their average pace.
  function results() {
    const win = race.order[0]
    return race.order.map((c) => {
      const left = race.laps * course.length - c.total
      const time = c.finishTime ?? race.time + left / (c.total / race.time)
      return { id: c.id, name: c.name, color: c.color, isPlayer: !!c.isPlayer, place: c.place, time, gap: time - (win.finishTime ?? time), best: c.bestLap }
    })
  }
  return race
}

// seconds ahead (-) or behind (+) a stored lap at the same distance round
function deltaTo(trace, s, t) {
  if (!trace?.length) return null
  let lo = 0, hi = trace.length - 1
  while (lo < hi) { const m = (lo + hi) >> 1; if (trace[m][1] < s) lo = m + 1; else hi = m }
  const b = trace[lo], a = trace[Math.max(0, lo - 1)]
  const f = b[1] > a[1] ? Math.min(1, Math.max(0, (s - a[1]) / (b[1] - a[1]))) : 0
  return t - (a[0] + (b[0] - a[0]) * f)
}

// Pose of a stored lap `t` seconds in, for the ghost car.
export function ghostAt(trace, t, out) {
  if (!trace?.length || t > trace[trace.length - 1][0] + 0.2) return null
  let lo = 0, hi = trace.length - 1
  while (lo < hi) { const m = (lo + hi) >> 1; if (trace[m][0] < t) lo = m + 1; else hi = m }
  const b = trace[lo], a = trace[Math.max(0, lo - 1)]
  const f = b[0] > a[0] ? Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))) : 0
  const flip = a[5] * b[5] + a[6] * b[6] + a[7] * b[7] + a[8] * b[8] < 0 ? -1 : 1
  for (let k = 0; k < 7; k++) out[k] = a[k + 2] + ((k > 2 ? flip : 1) * b[k + 2] - a[k + 2]) * f
  return out
}
