import { useGame } from '../state/store'
import { useTuning } from '../state/tuning'

// [key, label, min, max, step]
const GROUPS = [
  ['Power & Brakes', [
    ['engineForce', 'Engine power', 5, 90, 1],
    ['topSpeed', 'Top speed', 80, 320, 5],
    ['throttleRate', 'Throttle response', 1, 12, 0.5],
    ['engineBrake', 'Engine braking', 0, 6, 0.1],
    ['brakeForce', 'Brake force', 0.05, 0.6, 0.01], // brake locks wheels fast; usable range is small
  ]],
  ['Grip & Drift', [
    ['gripFront', 'Front grip', 0.5, 4, 0.05],
    ['gripRear', 'Rear grip', 0.5, 4, 0.05],
    ['slipFalloff', 'Slide looseness', 0, 2.5, 0.05],
    ['powerSlide', 'Power oversteer', 0, 2, 0.05],
    ['driftGrip', 'Handbrake slide', 0.2, 2, 0.05],
    ['driftAssist', 'Drift stability', 0, 1.5, 0.05],
  ]],
  ['Steering', [
    ['maxSteer', 'Steering lock', 0.2, 0.9, 0.01],
    ['highSpeedSteer', 'High-speed steer', 0.05, 0.4, 0.01],
    ['steerLerp', 'Steering speed', 1, 12, 0.5],
  ]],
  ['Barriers', [
    ['wallStart', 'Barrier reach', 0, 4, 0.1],
    ['wallPush', 'Barrier firmness', 0, 40, 1],
    ['wallBounce', 'Barrier bounce', 0, 1.5, 0.05],
  ]],
]

function Row({ k, label, min, max, step }) {
  const value = useTuning((s) => s[k])
  const setParam = useTuning((s) => s.setParam)
  return (
    <label className="setup-row">
      <span className="setup-label">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => setParam(k, parseFloat(e.target.value))}
      />
      <span className="setup-val">{Number(value).toFixed(step < 1 ? 2 : 0)}</span>
    </label>
  )
}

export function Setup() {
  const open = useGame((s) => s.setupOpen)
  const toggle = useGame((s) => s.toggleSetup)
  const reset = useTuning((s) => s.reset)

  if (!open) return null

  return (
    <div className="setup">
      <div className="setup-head">
        <h2>CAR SETUP</h2>
        <button className="setup-close" onClick={toggle} title="Close (P)">✕</button>
      </div>
      <div className="setup-body">
        {GROUPS.map(([title, knobs]) => (
          <div key={title} className="setup-group">
            <h3>{title}</h3>
            {knobs.map(([k, label, min, max, step]) => (
              <Row key={k} k={k} label={label} min={min} max={max} step={step} />
            ))}
          </div>
        ))}
      </div>
      <div className="setup-foot">
        <button className="setup-reset" onClick={reset}>↺ Reset to defaults</button>
        <span className="setup-hint">changes apply live</span>
      </div>
    </div>
  )
}
