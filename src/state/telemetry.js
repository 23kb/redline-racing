// Fast-changing, per-frame values. Kept OUTSIDE React state so the 60fps game loop
// never triggers React re-renders. The HUD reads these imperatively via its own rAF loop.
export const telemetry = {
  speed: 0, // km/h (absolute)
  fwd: 0, // signed forward speed m/s
  rpm: 0, // 0..1 for the rev bar / engine pitch
  gear: 1,
  throttle: 0, // 0..1
  brake: 0, // 1 = service brake pressed (excludes engine-brake coast); drives tyre screech
  handbrake: 0, // 1 = handbrake held; drives tyre screech
  steer: 0, // -1..1 (visual)
  steerAngle: 0, // radians, drives the model's front wheels
  drift: 0, // 0..1 lateral slip amount
  grounded: true,
  offTrack: false,
  currentLap: 0, // ms elapsed on current lap
  lapProgress: 0, // 0..1 around the spline
  shake: 0, // camera impact shake, decays in ChaseCamera
  x: 0, // world position (for the minimap)
  y: 0,
  z: 0,
  heading: 0, // yaw radians
}

export function resetTelemetry() {
  Object.assign(telemetry, {
    speed: 0, fwd: 0, rpm: 0, gear: 1, throttle: 0, brake: 0, handbrake: 0,
    steer: 0, drift: 0, grounded: true, offTrack: false,
    currentLap: 0, lapProgress: 0,
  })
}

// ms -> "0:00.000" / "0:00.00"
export function formatTime(ms, hundredths = false) {
  if (ms == null || !isFinite(ms) || ms <= 0) return hundredths ? '0:00.00' : '0:00.000'
  const total = Math.floor(ms)
  const m = Math.floor(total / 60000)
  const s = Math.floor((total % 60000) / 1000)
  if (hundredths) {
    const cs = Math.floor((total % 1000) / 10)
    return `${m}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`
  }
  const mss = total % 1000
  return `${m}:${String(s).padStart(2, '0')}.${String(mss).padStart(3, '0')}`
}
