// The overlay that makes Jev's driving visible: every decision, its probabilities,
// how long it took and what it has cost so far. Off unless Jev is driving (press J).
import { useEffect, useRef, useState } from 'react'
import { jevHud, TARGET_SPEED } from '../game/jevDriver'

const LINE_ORDER = ['far_left', 'left', 'middle', 'right', 'far_right']
const SPEED_ORDER = ['crawl', 'slow', 'steady', 'quick', 'flat_out']
const LABEL = {
  far_left: 'FAR LEFT', left: 'LEFT', middle: 'MIDDLE', right: 'RIGHT', far_right: 'FAR RIGHT',
  ...Object.fromEntries(Object.entries(TARGET_SPEED).map(([k, v]) => [k, `${v} KM/H`])),
}

function Row({ name, p, active }) {
  const pct = Math.round((p || 0) * 100)
  return (
    <div className="jev-row">
      <span className={active ? 'jev-name jev-on' : 'jev-name'}>{LABEL[name] || name}</span>
      <span className="jev-bar"><i style={{ width: `${pct}%` }} className={active ? 'jev-on-bg' : ''} /></span>
      <span className="jev-pct">{pct}%</span>
    </div>
  )
}

export function JevPanel() {
  const [, force] = useState(0)
  const raf = useRef(null)

  useEffect(() => {
    const loop = () => {
      force((n) => (n + 1) % 1000)
      raf.current = requestAnimationFrame(loop)
    }
    raf.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf.current)
  }, [])

  if (!jevHud.on) return null

  return (
    <div className="jev-panel">
      <div className="jev-head">
        <span className="jev-dot" />
        {jevHud.pure ? 'JEV DRIVING · NO LIMITS' : 'JEV DRIVING'}
        <span className="jev-ms">{jevHud.ms} ms</span>
      </div>

      {jevHud.error && <div className="jev-err">{jevHud.error}</div>}

      <div className="jev-q">line in 40 m</div>
      {LINE_ORDER.map((k) => (
        <Row key={k} name={k} p={jevHud.lineProbs && jevHud.lineProbs[k]} active={jevHud.line === k} />
      ))}

      <div className="jev-q">target speed</div>
      {SPEED_ORDER.map((k) => (
        <Row key={k} name={k} p={jevHud.speedProbs && jevHud.speedProbs[k]} active={jevHud.speed === k} />
      ))}

      {jevHud.laps.length > 0 && (
        <div className="jev-laps">
          {jevHud.laps.slice(-5).map((ms, i) => (
            <span key={i}>{(ms / 1000).toFixed(2)}</span>
          ))}
        </div>
      )}

      <div className="jev-foot">
        <span>{jevHud.decisions} decisions{jevHud.tows ? ` · ${jevHud.tows} tows` : ''}{jevHud.respawns ? ` · ${jevHud.respawns} spins` : ''}</span>
        <span>${jevHud.cost.toFixed(4)}</span>
      </div>
      <div className="jev-risk">
        sector {jevHud.sector + 1}, speed trim {jevHud.trim >= 0 ? '+' : ''}{Math.round(jevHud.trim * 100)}%
      </div>
      {jevHud.risk != null && (
        <div className={jevHud.risk > 0.5 ? 'jev-risk jev-risk-hi' : 'jev-risk'}>
          about to go off: {Math.round(jevHud.risk * 100)}%
        </div>
      )}
    </div>
  )
}
