// Free-roam mode: drive the real Laguna Seca GLB instead of the procedural spline track.
// Disables off-track penalty / barrier bounce / lap timing (none map to a real GLB yet).
export const FREE_ROAM = true

// All the knobs that define how the car FEELS. These are the Leva defaults.
// Tuned by feel — the whole game lives or dies here, so they're all live-tunable in-game.
export const TUNING = {
  // power & braking — GTA-style arcade: punchy, forgiving, slidey
  // (scaled up with mass 3→4.5 so it stays weighty without going sluggish)
  engineForce: 27, // drive force per powered wheel
  reverseForce: 13,
  brakeForce: 0.3, // ~1.8g hard brake (0.15 was too weak, 1+ locks into a near-instant stop). decel ≈
  // 56×force m/s², so the usable range is tiny (~0.1–0.4) — SETUP slider is scaled to match.
  topSpeed: 180, // km/h — lowered from 230 (felt too fast / toy-like); engine fades approaching this
  throttleRate: 4.0, // weightier power build-up (was 5.5 — felt instant/weightless)
  engineBrake: 0.02, // very light coast-down off-throttle (GTA cars roll a long way)
  // steering — eased to kill the twitchy "tap = full lock" toy feel; turns in gradually now
  maxSteer: 0.30, // radians at a standstill (was 0.38 — too sharp)
  highSpeedSteer: 0.09, // radians cap at top speed (tighter so it's stable at speed)
  steerLerp: 3.5, // gentler wheel turn-in (was 5 — felt instant)
  dirtGripMul: 0.4, // grip multiplier when off the tarmac (dirt/grass = skid)
  // grip & drift — a GTA-ish "traction curve": grippy until you push past the limit,
  // then the rear lets go into a controllable slide you hold/catch with steer+throttle.
  gripFront: 3.2,
  gripRear: 3.0, // planted, just a hint of oversteer — controllable, not drift-happy (tarmac; dirt grip handled by surface logic)
  slipFalloff: 0.15, // gentle: the rear barely loses grip sliding, so it won't run away on you
  driftGrip: 1.4, // rear grip while handbraking (deliberate, controllable slides)
  powerSlide: 0.25, // mild power oversteer
  driftAssist: 0.6, // damps yaw during a slide so it holds an angle instead of spinning out
  // barrier cushion
  wallStart: 0.8, // how far past the road edge the barrier cushion engages
  wallPush: 16, // cushion firmness
  wallBounce: 0.5, // how much you bounce off a barrier (0 = stop dead, higher = bouncier)
  // suspension (stiffness scales ~linearly with mass; mass 4.5 -> ~62)
  // softer + more travel + higher ride height so the chassis rides the real track's bumps/slopes
  // instead of scraping/catching on them (a major jerk source on a trimesh)
  suspensionStiffness: 62,
  suspensionRest: 0.26, // more ground clearance
  suspensionTravel: 0.27, // eased back from 0.32 — too much travel let the nose dive under braking
  suspensionDamp: 7.5, // higher compression damping = anti-dive + settles jitter
  // body
  linearDamp: 0.06, // lower = more momentum / coasting
  angularDamp: 1.6, // more planted rotation (less darty/weightless, resists nose-dive pitch)
}

// Geometry / mesh layout of the car (metres, car space: +Z = forward).
export const CAR = {
  // chassis collider half-extents [x(width/2), y(height/2), z(length/2)]
  half: [0.82, 0.3, 1.7],
  mass: 4.5, // up from 3 — more inertia = weightier, less toy-car/weightless
  comOffsetY: -0.7, // lower CoM (was -0.5) -> kills wheelie/endo/rollover, incl. nose-over under braking
  wheelRadius: 0.35,
  wheelWidth: 0.26,
  // wheel connection points (chassis-local). Front wheels steer, rear wheels drive.
  wheels: [
    { x: -0.82, y: -0.12, z: 1.15, front: true, drive: false }, // FL
    { x: 0.82, y: -0.12, z: 1.15, front: true, drive: false }, // FR
    { x: -0.82, y: -0.12, z: -1.25, front: false, drive: true }, // RL
    { x: 0.82, y: -0.12, z: -1.25, front: false, drive: true }, // RR
  ],
}

export const SUSPENSION_DIR = { x: 0, y: -1, z: 0 }
export const AXLE_DIR = { x: -1, y: 0, z: 0 }
