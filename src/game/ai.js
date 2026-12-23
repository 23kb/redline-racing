// Computer drivers. They hold the same pedals and wheel as the player: aim at a point on the
// racing line, hit the speed the course says is possible there, and move over to pass.
import { sample } from './course.js'
import { CAR } from './config.js'
import { lockAt } from './vehicle.js'

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)
const aim = {}
const look = {}

// car: race entry. field: every entry. pace: 1 = drives the ideal profile.
export function driveAI(car, field, course, dt, pace) {
  const { veh, loc, ai } = car
  const v = Math.max(0, veh.speed)
  const here = course.pts[loc.index]

  // ---- traffic: pick a lane offset relative to the racing line ----
  let wantLane = 0, lift = 1
  for (const o of field) {
    if (o === car) continue
    let ds = o.loc.s - loc.s
    if (ds > course.length / 2) ds -= course.length
    if (ds < -course.length / 2) ds += course.length
    const side = o.loc.offset - loc.offset // + = they are to our right
    if (Math.abs(ds) < 5.2) {
      // alongside: leave them room
      if (Math.abs(side) < 2.7) wantLane += side > 0 ? -1.6 : 1.6
    } else if (ds > 0 && ds < 9 + v * 0.55) {
      const closing = v - Math.max(0, o.veh.speed)
      const mine = here.line + ai.lane
      if (closing > -1 && Math.abs(o.loc.offset - mine) < 2.4) {
        const roomRight = here.right - o.loc.offset, roomLeft = here.left + o.loc.offset
        const target = roomRight > roomLeft ? o.loc.offset + 2.9 : o.loc.offset - 2.9
        wantLane = target - here.line
        // nowhere to go yet: tuck in behind rather than ram them
        if (ds < 5 + closing * 0.9 && Math.abs(side) < 2) lift = clamp((ds - 4.6) / 4, 0, 1) * 0.9
      }
    }
  }
  ai.lane += clamp(wantLane - ai.lane, -4.2 * dt, 4.2 * dt)

  // ---- wheel ----
  const ahead = clamp(5 + v * 0.36, 8, 34)
  const p = sample(course, loc.s + ahead, aim)
  const edge = 1.25
  const off = clamp(p.line + ai.lane, -(p.left - edge), p.right - edge)
  const pos = car.pos
  const dx = p.x - p.tz * off - pos.x, dz = p.z + p.tx * off - pos.z
  const h = car.heading
  const right = -dx * Math.cos(h) + dz * Math.sin(h), fwd = dx * Math.sin(h) + dz * Math.cos(h)
  const e = Math.atan2(right, Math.max(1, fwd))
  const want = -Math.atan((2 * CAR.wheelBase * Math.sin(e)) / Math.hypot(dx, dz)) * 1.25
  veh.input.steer = clamp((want + veh.slide * 0.3) / lockAt(v), -1, 1)

  // ---- pedals ----
  const q = sample(course, loc.s + 3 + v * 0.16, look)
  const offLine = Math.abs(loc.offset - (here.line + ai.lane))
  let target = q.speed * pace * (1 - clamp((offLine - 1.5) * 0.03, 0, 0.12))
  if (Math.abs(e) > 0.5) target = Math.min(target, 9)
  const err = target - v
  veh.input.throttle = clamp(err * 0.55 + 0.25, 0, 1) * lift * (Math.abs(veh.slide) > 0.2 ? 0.4 : 1)
  veh.input.brake = err < -0.6 ? clamp(-err * 0.3, 0, 1) : lift < 0.3 ? 0.35 : 0
  veh.input.handbrake = false
}
