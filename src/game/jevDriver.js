// Jev drives the car.
//
// The split matters. Asking a model "left or right, right now" makes it fight a 400 ms
// round trip and the car saws down the road. So Jev answers the questions a driver
// actually answers: where across the track do I want to be in 40 metres, and how fast do
// I want to be going. Code then holds the wheel and the pedals to hit that, at 60fps.
//
// Jev picks the line and the speed. The controller is about twenty lines of maths.

import { useEffect, useRef } from 'react'
import { telemetry } from '../state/telemetry'
import { useGame } from '../state/store'
import { useTuning, TUNING_DEFAULTS } from '../state/tuning'
import { CAR, FREE_ROAM } from './config'
import { isTyping } from './input'
import { lockAt } from './vehicle'
import { track, nearestPoint, pointAhead, ready as trackReady } from './jevTrack'

const TICK_MS = 140 // request spacing; account limit is 1,200 requests/minute
const MAX_IN_FLIGHT = 2
// Pure pursuit: look further ahead the faster the car goes, about 1.8 s of travel.
// The wheel in this game turns in slowly, so a short look-ahead at speed weaves.
const aimDistance = (kmh) => clamp(6 + (kmh / 3.6) * 0.55, 8, 42)
const CROSS_TRACK_DEG_PER_M = 1.5 // pull back toward the chosen line; a long look-ahead cuts corners
const YAW_LEAD_S = 0.22 // small lead: enough to stop weaving, not enough to fight a steady corner
const STUCK_MS = 2200
const STALL_MS = 1100 // pressing throttle at a crawl while pointed well off the aim: back out
const REVERSE_MS = 1900
const HARD_STUCK_MS = 6000 // no progress at all for this long, anywhere: respawn
const TOW_OFF_M = FREE_ROAM ? 11 : 14 // this far from the line for TOW_MS at a crawl: put it back on the line
const TOW_MS = 3000
// ?pure: an experiment. Jev's speed goes straight to the pedals with none of the code's
// limits. Steering still follows Jev's chosen line, and stuck-car rescue stays on.
const PURE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('pure')
const PRICE_PER_INPUT_TOKEN = 42 / 1e9 // $42 per billion input tokens, output free

const MAX_SECTORS = 32 // the lap is split into stretches of ~60 m, each with its own memory
let SECTORS = 12
const TRIM_UP = 0.05 // a clean sector earns a little more speed next lap
const TRIM_DOWN = 0.12 // going off costs more than a clean lap earns
const TRIM_MAX = 0.3
const TRIM_MIN = -0.3

// Jev's car setup, all inside the ranges the in-game Setup panel allows. A driver with a
// 400 ms reaction time wants a car that turns in quickly and looks after itself in a slide.
const JEV_SETUP = {
  steerSpeed: 1.3,
  traction: 1,
  stability: 0.8,
  counterSteer: 0.75,
}
const applySetup = (on) => useTuning.setState(on ? JEV_SETUP : Object.fromEntries(Object.keys(JEV_SETUP).map((k) => [k, TUNING_DEFAULTS[k]])))

const LINE_OFFSET = { far_left: -6, left: -3, middle: 0, right: 3, far_right: 6 }
const TARGET_SPEED = FREE_ROAM
  ? { crawl: 50, slow: 75, steady: 110, quick: 155, flat_out: 220 } // full-size Laguna
  : { crawl: 40, slow: 60, steady: 90, quick: 120, flat_out: 150 }

// Cars.jsx applies this in its physics step: a tow truck, not a respawn to the start line.
export const towRequest = { pending: false }

export { TARGET_SPEED }

export const jevHud = {
  on: false,
  line: null,
  lineProbs: null,
  speed: null,
  speedProbs: null,
  risk: null,
  ms: 0,
  decisions: 0,
  tokens: 0,
  cost: 0,
  respawns: 0,
  tows: 0,
  error: null,
  state: null,
  targetSpeed: 0,
  targetOffset: 0,
  sector: 0,
  trim: 0,
  laps: [], // completed lap times, ms, in order
  pure: false,
}

// What Jev remembers between laps. Jev itself is stateless: every question is answered
// on its own. The notebook is code. Each sector keeps what happened last time through,
// which goes back into the state, plus a speed trim the controller applies.
const memory = {
  trim: new Array(MAX_SECTORS).fill(0),
  last: new Array(MAX_SECTORS).fill(null), // { topSpeed, wentOff }
  cur: new Array(MAX_SECTORS).fill(null),
}

function sectorOf(index, n) {
  const tk = track()
  SECTORS = clamp(Math.round((tk.length || 700) / 60), 12, MAX_SECTORS)
  return Math.min(SECTORS - 1, Math.floor((index / n) * SECTORS))
}

function noteSector(i, speed, off) {
  const c = memory.cur[i] || (memory.cur[i] = { topSpeed: 0, wentOff: false, frames: 0, offFrames: 0, ms: 0 })
  if (speed > c.topSpeed) c.topSpeed = speed
  c.frames += 1
  if (off) c.offFrames += 1
  c.wentOff = c.offFrames / c.frames > 0.3 // a real excursion, not a wheel on the grass
}

// Called when a lap finishes: roll this lap's notes into memory and adjust each trim.
// The judge is time. A stretch that got quicker keeps its trim and earns a little more;
// one that got slower gives back what it was just given. A big excursion costs extra.
function rollLap() {
  for (let i = 0; i < SECTORS; i++) {
    const c = memory.cur[i]
    if (!c) continue
    const prev = memory.last[i]
    let d = TRIM_UP
    if (prev && prev.ms && c.ms > prev.ms * 1.03) d = -TRIM_UP * 2
    if (c.wentOff) d = Math.min(d, -TRIM_DOWN)
    memory.trim[i] = clamp(memory.trim[i] + d, TRIM_MIN, TRIM_MAX)
    memory.last[i] = c
  }
  memory.cur = new Array(MAX_SECTORS).fill(null)
}

if (typeof window !== 'undefined') { window.__jev = jevHud; window.__jevMem = memory; window.__jevTuning = useTuning } // dev inspection

const deg = (rad) => (rad * 180) / Math.PI
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

function describeBend(d) {
  const a = Math.abs(d)
  if (a < 4) return 'straight'
  const side = d > 0 ? 'right' : 'left'
  const how = a > 28 ? 'sharp' : a > 12 ? 'medium' : 'slight'
  return `${how} ${side} bend, ${Math.round(a)} degrees`
}

// Car axes and where it sits on the track. Everything is phrased from the driver's seat
// so the model never has to do sign maths.
function readTrack() {
  const { x, z, heading } = telemetry
  const nr = nearestPoint(x, z)
  const fx = Math.sin(heading)
  const fz = Math.cos(heading)
  const rx = -fz
  const rz = fx
  const offset = (x - nr.cx) * rx + (z - nr.cz) * rz // + = right of the centre line
  const headingDeg = deg(Math.atan2(nr.tx * rx + nr.tz * rz, nr.tx * fx + nr.tz * fz))
  // Laguna flags "off" by road material, so a kerb counts. Off means the grass AND well away
  // from the line, the same meaning on both tracks.
  const off = telemetry.offTrack && nr.dist > track().half * 0.6
  return { nr, fx, fz, rx, rz, offset, headingDeg, off }
}

// Sharpest change of direction in the next `metres`, versus the track direction right here.
function sharpestAhead(t, metres) {
  let worst = 0
  for (let m = 5; m <= metres; m += 5) {
    const s = pointAhead(t.nr.index, m)
    const d = Math.abs(deg(Math.atan2(s.tx * -t.nr.tz + s.tz * t.nr.tx, s.tx * t.nr.tx + s.tz * t.nr.tz)))
    if (d > worst) worst = d
  }
  return worst
}

// A braking marker, not a decision: the fastest a car of this grip can go and still make every
// bend inside `metres`. Jev's chosen speed applies underneath it.
const CAP = 0.76 // Jev holds a lane, which is tighter than the racing line these speeds are for
function cornerCap(t, metres) {
  let v = Infinity
  for (let m = 0; m <= metres; m += 8) v = Math.min(v, pointAhead(t.nr.index, m).speed)
  return v * 3.6 * CAP
}

function buildState(t) {
  const { speed, drift } = telemetry
  const offTrack = t.off
  const tk = track()
  // bends are track geometry: measured against the track direction here, not the car's
  // heading, so a car that is 30 degrees off-line does not see a phantom bend
  const ahead = (metres) => {
    const s = pointAhead(t.nr.index, metres)
    return describeBend(deg(Math.atan2(s.tx * -t.nr.tz + s.tz * t.nr.tx, s.tx * t.nr.tx + s.tz * t.nr.tz)))
  }
  const side = t.offset > 0 ? 'right' : 'left'
  const mem = memory.last[sectorOf(t.nr.index, tk.n)]

  return {
    track: `${tk.name}, closed circuit, about ${tk.half * 2} m of usable tarmac, grass and barriers outside, timed lap`,
    last_lap_through_this_stretch: mem
      ? mem.wentOff
        ? `you ran off the tarmac here, carrying ${Math.round(mem.topSpeed)} km/h; it took ${(mem.ms / 1000).toFixed(1)} s`
        : `you came through here at up to ${Math.round(mem.topSpeed)} km/h, stayed on, took ${(mem.ms / 1000).toFixed(1)} s`
      : 'first time through here',
    speed_kmh: Math.round(speed),
    on_tarmac: !offTrack,
    rear_sliding: drift > 0.35,
    position: offTrack
      ? `off the tarmac, past the ${side} edge`
      : `${Math.abs(t.offset).toFixed(1)} m ${side} of the centre line (the edge is about ${tk.half} m out on each side)`,
    heading: Math.abs(t.headingDeg) < 3
      ? 'pointed straight down the track'
      : `the track runs ${Math.round(Math.abs(t.headingDeg))} degrees to your ${t.headingDeg > 0 ? 'right' : 'left'}`,
    track_20m_ahead: ahead(20),
    track_45m_ahead: ahead(45),
    track_90m_ahead: ahead(90),
    track_150m_ahead: ahead(150),
    sharpest_bend_within_50m: `${Math.round(sharpestAhead(t, 50))} degrees`,
  }
}

const QUESTIONS = {
  line: null, // built per track by questionsFor(), so the metres in the criteria are real
  speed: {
    type: 'choice',
    instructions:
      'Choose the speed this car should be carrying in about 40 metres. This is a timed lap, so being slow is expensive, but arriving at a bend too fast puts the car on the grass and costs far more. What happened on the last lap through this same stretch is the best guide you have: if the car held on there, it can carry more this time.',
    criteria: {
      crawl: `About ${TARGET_SPEED.crawl} km/h. A hairpin or a blind, very tight turn is right there.`,
      slow: `About ${TARGET_SPEED.slow} km/h. A sharp bend is right there, or the car is out of shape.`,
      steady: `About ${TARGET_SPEED.steady} km/h. A medium bend, or the car is gathering its line back up.`,
      quick: `About ${TARGET_SPEED.quick} km/h. A gentle bend, or the exit of a corner onto a clear road.`,
      flat_out: `About ${TARGET_SPEED.flat_out} km/h. A straight, with nothing sharp inside the next 150 metres.`,
    },
  },
  risk: {
    type: 'noul',
    instructions: 'On its current line and speed, this car leaves the tarmac within the next two seconds.',
  },
}

// The line question names real distances for whichever track is loaded.
let questionsCache = null
function questionsFor(tk) {
  if (questionsCache && questionsCache.name === tk.name) return questionsCache.q
  const far = Math.round(6 * tk.lineScale * 10) / 10
  const near = Math.round(3 * tk.lineScale * 10) / 10
  const q = {
    ...QUESTIONS,
    line: {
      type: 'choice',
      instructions:
        'You are driving a race car on a closed circuit, on a flying lap. Choose where across the track the car should be about 40 metres from here. Use the racing line. For a right-hand bend that means sitting on the LEFT side going in, cutting close to the RIGHT edge at the middle of the bend, then drifting back out to the LEFT on the way out. A left-hand bend is the mirror of that. On a straight with nothing close, the middle is fine. Left and right are from the driver seat.',
      criteria: {
        far_left: `Well left, about ${far} m left of the centre line. The entry to a right-hand bend, the apex of a left-hand one, or the exit of a right-hander.`,
        left: `A little left, about ${near} m left of the centre line.`,
        middle: 'On the centre line. Nothing nearby demands a side.',
        right: `A little right, about ${near} m right of the centre line.`,
        far_right: `Well right, about ${far} m right of the centre line. The entry to a left-hand bend, the apex of a right-hand one, or the exit of a left-hander.`,
      },
    },
  }
  questionsCache = { name: tk.name, q }
  return q
}

export function useJevDriver(controls) {
  const timer = useRef(null)
  const ctrlTimer = useRef(null)
  const inFlight = useRef(0)
  const target = useRef({ offset: 0, speed: TARGET_SPEED.steady })
  const backoffUntil = useRef(0)
  const stuckSince = useRef(0)
  const moved = useRef(false)
  const offSince = useRef(0)
  const recover = useRef({ until: 0, dir: 0, stallSince: 0, retries: 0, lastAt: 0 })
  const slowSince = useRef(0)
  const prevSector = useRef(-1)
  const sectorStart = useRef(0)
  const yawTrack = useRef({ h: 0, t: 0, rate: 0 })

  useEffect(() => {
    const clearKeys = () => {
      const c = controls.current
      c.left = c.right = c.forward = c.back = false
      delete c.axis
    }

    // ---- the controller: hit Jev's line and speed, sixty times a second ----
    const drive = () => {
      if (!jevHud.on || useGame.getState().phase !== 'racing') return
      if (!trackReady()) return
      const c = controls.current
      const t = readTrack()

      // notes for this stretch of track, used by the next lap
      const tk = track()
      const sector = sectorOf(t.nr.index, tk.n)
      noteSector(sector, telemetry.speed, t.off)
      const nowMs = performance.now()
      if (sector !== prevSector.current) {
        if (prevSector.current >= 0 && memory.cur[prevSector.current]) {
          memory.cur[prevSector.current].ms += nowMs - sectorStart.current
        }
        prevSector.current = sector
        sectorStart.current = nowMs
      }

      // aim at a point down the track, offset by the line Jev chose
      const s = pointAhead(t.nr.index, aimDistance(telemetry.speed))
      const aimX = s.x - s.tz * target.current.offset
      const aimZ = s.z + s.tx * target.current.offset
      const dx = aimX - telemetry.x
      const dz = aimZ - telemetry.z
      // angle to the aim point from the driver's seat: + = it lies to the right, plus a
      // cross-track term so the car returns to the line rather than only chasing a far point
      const lateralErr = target.current.offset - t.offset // + = the line is to the right
      const crossGain = clamp(telemetry.speed / 40, 0, 1) // no pull at a standstill (it wedged the car into the pit wall)
      const angle = deg(Math.atan2(dx * t.rx + dz * t.rz, dx * t.fx + dz * t.fz))
        + clamp(lateralErr * CROSS_TRACK_DEG_PER_M * crossGain, -8, 8)

      // recovery: nose into a wall or pointed the wrong way at a crawl. Reverse with the wheel
      // the other way, which swings the nose round towards the aim point.
      const now = performance.now()
      const rec = recover.current
      if (now < rec.until) {
        c.forward = false
        c.back = true
        c.axis = rec.dir > 0 ? 1 : -1
        return
      }
      // pushing and not moving, whatever the angle: back out
      if (telemetry.speed < 3 && (c.forward || Math.abs(angle) > 40)) {
        if (!rec.stallSince) rec.stallSince = now
        else if (now - rec.stallSince > STALL_MS) {
          // a retry soon after the last one: the same move put it back in the wall,
          // so back out longer and swing the other way
          const retry = now - rec.lastAt < 7000 ? rec.retries + 1 : 0
          rec.retries = retry
          rec.lastAt = now
          rec.until = now + REVERSE_MS + retry * 900
          const dir = angle < 0 ? -1 : 1 // aim is left: reverse with right lock
          rec.dir = retry % 2 === 1 ? -dir : dir
          rec.stallSince = 0
          jevHud.reversals = (jevHud.reversals || 0) + 1
          return
        }
      } else rec.stallSince = 0

      // yaw rate, so the controller steers for where the nose is heading (damping)
      const yaw = yawTrack.current
      let dh = telemetry.heading - yaw.h
      while (dh > Math.PI) dh -= 2 * Math.PI
      while (dh < -Math.PI) dh += 2 * Math.PI
      const dt = yaw.t ? (nowMs - yaw.t) / 1000 : 0
      if (dt > 0.005) yaw.rate = yaw.rate * 0.7 + (dh / dt) * 0.3
      yaw.h = telemetry.heading
      yaw.t = nowMs
      // heading grows anticlockwise here (forward = sin h, cos h; right = -cos h, sin h), so a
      // positive yaw rate turns the nose LEFT and opens a rightward angle: add, don't subtract
      const angleLead = angle + deg(yaw.rate) * YAW_LEAD_S

      // the wheel angle whose arc passes through the aim point, as a share of full lock at this
      // speed. The car's axis is +1 for full left, so a rightward angle
      // (positive) becomes a negative axis.
      c.left = c.right = false
      // on grass the grip is about half of tarmac: full lock there spins the car, so ease the wheel
      const lock = telemetry.offTrack && telemetry.speed > 15 ? 0.45 : 1 // at a crawl it needs full lock to get out
      const reach = Math.max(6, Math.hypot(dx, dz))
      const wheel = Math.atan((2 * CAR.wheelBase * Math.sin(clamp(angleLead, -90, 90) * Math.PI / 180)) / reach)
      c.axis = clamp((-wheel * 1.35) / lockAt(telemetry.speed / 3.6), -lock, lock)

      // pedals hold the speed Jev asked for, trimmed by how this sector went last lap
      const v = telemetry.speed
      // the notebook trims Jev's speed AND the corner limits, so a bend that never costs time
      // gets taken faster lap after lap; one that does gets slower again
      const trim = 1 + memory.trim[sector]
      const capTrim = 1 + memory.trim[sector] * 0.75 // a bend's limit moves most of the way with it
      const brakeLook = clamp(5 + v * 0.16, 8, 40) // metres: more speed needs more warning
      let want = Math.min(target.current.speed * trim, cornerCap(t, brakeLook) * capTrim)
      // pointed well off the track direction, or on the grass: gather it up before pushing
      if (Math.abs(t.headingDeg) > 25) want = Math.min(want, 60)
      if (telemetry.offTrack) want = Math.min(want, 60)
      if (PURE) want = target.current.speed
      // the brake is strong (about 1.8 g), so give it a band or it stabs to a crawl
      c.forward = v < want - 2
      c.back = v > want + 5

      jevHud.targetSpeed = Math.round(want)
      jevHud.targetOffset = target.current.offset
      jevHud.sector = sector
      jevHud.trim = memory.trim[sector]
      jevHud.dist = +t.nr.dist.toFixed(1)
      jevHud.mat = telemetry.offTrack
      jevHud.keys = `ax${(c.axis ?? 0).toFixed(2)}${c.forward ? 'F' : '-'}${c.back ? 'B' : '-'} ang${Math.round(angle)}`
      jevHud.phase = useGame.getState().phase
    }

    // ---- the decisions: ask Jev where to be and how fast ----
    const tick = async () => {
      if (!jevHud.on || inFlight.current >= MAX_IN_FLIGHT) return
      if (useGame.getState().phase !== 'racing') return
      if (performance.now() < backoffUntil.current) return
      if (!trackReady()) return

      // tow: put the car back on the line a few metres ahead, pointed down the track
      const tow = () => {
        towRequest.pending = true
        jevHud.tows += 1
        slowSince.current = 0
        stuckSince.current = 0
        offSince.current = 0
        moved.current = false
      }

      // spun off and stopped: respawn rather than sit there asking the same question
      // only a car that was moving can be stuck; right after a (re)spawn it is still settling
      if (telemetry.speed > 15) moved.current = true
      // well off the line and crawling (grass, or beyond a barrier it cannot get back through):
      // tow it to the line a few metres ahead, pointed down the track
      {
        const rt = readTrack()
        if (rt.nr.dist > TOW_OFF_M && telemetry.speed < 25) {
          if (!offSince.current) offSince.current = performance.now()
          else if (performance.now() - offSince.current > TOW_MS) { tow(); return }
        } else offSince.current = 0
      }
      // fallback: nothing has worked for a long time, wherever the car is: tow it
      if (telemetry.speed < 4) {
        if (!slowSince.current) slowSince.current = performance.now()
        else if (performance.now() - slowSince.current > HARD_STUCK_MS) { tow(); return }
      } else slowSince.current = 0
      if (moved.current && readTrack().off && telemetry.speed < 4) {
        if (!stuckSince.current) stuckSince.current = performance.now()
        else if (performance.now() - stuckSince.current > STUCK_MS) { tow(); return }
      } else stuckSince.current = 0

      inFlight.current += 1
      const state = buildState(readTrack())
      jevHud.state = state
      try {
        const r = await fetch('/api/jev', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ state, model: 'jev-latest', questions: questionsFor(track()) }),
        })
        const data = await r.json()
        if (r.status === 429) {
          backoffUntil.current = performance.now() + 1500
          jevHud.error = 'rate limited, backing off'
          return
        }
        if (!r.ok || !data.answers) {
          jevHud.error = data.error || `HTTP ${r.status}`
          return
        }
        const line = data.answers.line
        const speed = data.answers.speed
        const wantOffset = clamp((LINE_OFFSET[line.choice] ?? 0) * track().lineScale, -track().half + 1.5, track().half - 1.5)
        target.current = {
          offset: target.current.offset * 0.5 + wantOffset * 0.5, // blend, so a flip-flop does not weave
          speed: TARGET_SPEED[speed.choice] ?? TARGET_SPEED.steady,
        }

        jevHud.error = null
        jevHud.line = line.choice
        jevHud.lineProbs = line.probabilities
        jevHud.speed = speed.choice
        jevHud.speedProbs = speed.probabilities
        jevHud.risk = data.answers.risk ? data.answers.risk.noul : null
        jevHud.ms = data._ms || 0
        jevHud.decisions += 1
        const inTok = (data.usage && data.usage.input_tokens) || 0
        jevHud.tokens += inTok
        jevHud.cost += inTok * PRICE_PER_INPUT_TOKEN
      } catch (e) {
        jevHud.error = String(e && e.message ? e.message : e)
      } finally {
        inFlight.current -= 1
      }
    }

    const onKey = (e) => {
      if (e.code !== 'KeyJ' || isTyping()) return
      jevHud.on = !jevHud.on
      globalThis.__jevDriving = jevHud.on
      applySetup(jevHud.on)
      if (!jevHud.on) clearKeys()
    }

    // a finished lap rolls the notebook forward
    const unsub = useGame.subscribe((s, prev) => {
      if (s.lap !== prev.lap && s.lastLap) {
        jevHud.laps = [...jevHud.laps, s.lastLap]
        rollLap()
      }
    })

    if (new URLSearchParams(location.search).get('jev') === '1') jevHud.on = true
    globalThis.__jevDriving = jevHud.on
    jevHud.pure = PURE
    applySetup(jevHud.on)
    window.addEventListener('keydown', onKey)
    timer.current = setInterval(tick, TICK_MS)
    ctrlTimer.current = setInterval(drive, 16)
    return () => {
      window.removeEventListener('keydown', onKey)
      unsub()
      applySetup(false)
      clearInterval(timer.current)
      clearInterval(ctrlTimer.current)
    }
  }, [controls])
}
