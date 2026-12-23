// Normal play is the real Laguna Seca. `?spline` switches to the small procedural circuit,
// which the Jev driver demo also uses.
export const FREE_ROAM = !(typeof location !== 'undefined' && new URLSearchParams(location.search).has('spline'))

// How the car FEELS, in real units. Everything here is live-tunable in the in-game Setup panel.
export const TUNING = {
  power: 1, // engine output multiplier (1 = ~560 hp)
  brakes: 1, // brake force multiplier; ABS keeps the wheels just short of locking
  topSpeed: 290, // km/h, where drag and power balance
  gripFront: 1.55, // tyre friction coefficient on tarmac
  gripRear: 1.66, // a touch more than the front = stable; lower it for a tail-happy car
  dirtGrip: 0.5, // grip multiplier off the tarmac
  downforce: 1, // aero load multiplier, matters above ~120 km/h
  steerSpeed: 1, // how fast the wheel turns to full lock
  steerHelp: 0.8, // keyboard only: gentle pull towards the way the road goes, 0 = off
  counterSteer: 0.65, // how much the front wheels follow a slide on their own (0 = all you)
  traction: 0.85, // traction control, 1 = never spins the rears, 0 = off
  stability: 0.5, // damps the spin once the car is already sliding
  driftGrip: 0.5, // rear grip left while the handbrake is on
}

// Car geometry in metres. Car space: +Z forward, +Y up, +X is the driver's LEFT.
export const CAR = {
  half: [0.94, 0.36, 2.16], // chassis collider half extents
  colliderY: 0.12, // lifted so kerbs go under the car, not into it
  mass: 1350,
  comY: -0.2,
  inertia: { x: 2100, y: 2300, z: 620 },
  wheelBase: 2.65,
  wheelRadius: 0.35,
  // suspension mounts; `front` wheels steer, rear wheels drive
  wheels: [
    { x: 0.82, y: 0.1, z: 1.32, front: true },
    { x: -0.82, y: 0.1, z: 1.32, front: true },
    { x: 0.82, y: 0.1, z: -1.33, front: false },
    { x: -0.82, y: 0.1, z: -1.33, front: false },
  ],
  suspension: { length: 0.42, travel: 0.24, stiffness: 62000, damping: 6200, antiRoll: 16000 },
}
// chassis origin height above flat ground when parked (static spring compression included)
export const RIDE_HEIGHT = CAR.suspension.length + CAR.wheelRadius - CAR.wheels[0].y - (CAR.mass * 9.81) / 4 / CAR.suspension.stiffness
