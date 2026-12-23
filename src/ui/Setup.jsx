import { useGame } from '../state/store'
import { useTuning } from '../state/tuning'

// [key, label, min, max, step]
const GROUPS = [
  ['Power & brakes', [
    ['power', 'Engine power', 0.5, 1.8, 0.05],
    ['topSpeed', 'Top speed (km/h)', 180, 360, 5],
    ['brakes', 'Brake force', 0.5, 1.5, 0.05],
    ['traction', 'Traction control', 0, 1, 0.05],
  ]],
  ['Grip', [
    ['gripFront', 'Front grip', 1, 2.2, 0.01],
    ['gripRear', 'Rear grip', 1, 2.2, 0.01],
    ['downforce', 'Downforce', 0, 2.5, 0.05],
    ['dirtGrip', 'Grip off the road', 0.25, 1, 0.05],
  ]],
  ['Steering & slides', [
    ['steerHelp', 'Steering help (keys)', 0, 1, 0.05],
    ['steerSpeed', 'Steering speed', 0.5, 2, 0.05],
    ['counterSteer', 'Counter-steer help', 0, 1, 0.05],
    ['stability', 'Slide stability', 0, 1.5, 0.05],
    ['driftGrip', 'Handbrake rear grip', 0.2, 1, 0.05],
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
        <span className="setup-hint">your car only, applies live</span>
      </div>
    </div>
  )
}
