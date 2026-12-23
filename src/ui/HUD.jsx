import { useEffect, useRef, useState } from 'react'
import { useGame } from '../state/store'
import { telemetry, formatTime } from '../state/telemetry'
import { audio } from '../game/audio'
import { race, session } from '../game/session'
import { Speedo } from './Speedo'
import { medalFor } from './medals'

export function HUD() {
  const phase = useGame((s) => s.phase)
  const mode = useGame((s) => s.mode)
  const laps = useGame((s) => s.laps)
  const lap = useGame((s) => s.lap)
  const lastLap = useGame((s) => s.lastLap)
  const lastValid = useGame((s) => s.lastValid)
  const bestLap = useGame((s) => s.bestLap)
  const pbFlash = useGame((s) => s.pbFlash)
  const [toast, setToast] = useState(null)
  const prevPb = useRef(pbFlash)
  const el = useRef({}).current
  const on = phase === 'racing' || phase === 'countdown'

  // per-frame HUD values, written straight to the DOM (no React re-render)
  useEffect(() => {
    if (!on) return
    let raf, tick = 0
    const text = (n, v) => { if (n && n.textContent !== v) n.textContent = v }
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const me = session.player
      if (!me) return
      text(el.time, formatTime(telemetry.currentLap, true))
      const d = me.delta
      text(el.delta, d == null || race.mode !== 'trial' ? '' : (d <= 0 ? '−' : '+') + Math.abs(d).toFixed(2))
      if (el.delta) el.delta.className = 'delta ' + (d <= 0 ? 'up' : 'down')
      const warn = me.wrongWay > 0.7 ? 'WRONG WAY' : me.loc.over > 25 ? 'PRESS R TO GET BACK' : me.cut >= 45 && race.mode === 'trial' ? 'LAP WON’T COUNT' : ''
      text(el.warn, warn)
      if (el.warn) el.warn.classList.toggle('on', !!warn)
      if (tick++ % 12 || race.mode !== 'race' || !race.order) return
      text(el.place, String(me.place))
      const rows = race.order
      rows.forEach((c, i) => {
        const row = el['row' + i]
        if (!row) return
        row.className = c.isPlayer ? 'me' : ''
        row.children[1].style.background = c.color
        text(row.children[2], c.name)
        const gap = (c.total - me.total) / Math.max(12, (c.total > me.total ? me : c).veh.speed)
        text(row.children[3], c.isPlayer || !race.live || race.time < 3 ? '' : (gap > 0 ? '−' : '+') + Math.min(99, Math.abs(gap)).toFixed(1))
      })
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [on, el])

  // lap-complete toast + sound
  useEffect(() => {
    if (!lap || lastLap == null) return
    const pb = pbFlash !== prevPb.current
    prevPb.current = pbFlash
    setToast({ lap, time: lastLap, pb, valid: lastValid, medal: pb && mode === 'trial' ? medalFor(lastLap) : null })
    if (pb) audio.pb()
    else audio.lap()
    const id = setTimeout(() => setToast(null), 3200)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lap])

  if (!on) return null
  const ref = (k) => (n) => { el[k] = n }

  return (
    <div className="hud">
      {mode === 'race' && (
        <div className="tower">
          <div className="tower-head">
            <span><b ref={ref('place')}>6</b><small>/6</small></span>
            <span>LAP <b>{Math.min(lap + 1, laps)}</b><small>/{laps}</small></span>
          </div>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} ref={ref('row' + i)}><em>{i + 1}</em><i /><span /><u /></div>
          ))}
        </div>
      )}

      <div className="clock">
        <div className="cur" ref={ref('time')}>0:00.00</div>
        <div className="delta" ref={ref('delta')} />
        <div className="row">
          <span>LAST <b>{lastLap != null ? formatTime(lastLap, true) : '—'}</b></span>
          <span>BEST <b className="pb">{bestLap != null ? formatTime(bestLap, true) : '—'}</b></span>
        </div>
      </div>

      <div className="warn" ref={ref('warn')} />
      <Speedo />

      {toast && (
        <div className={'toast' + (toast.pb ? ' pb' : '')}>
          <div className="t1">{!toast.valid ? 'OFF TRACK · NOT COUNTED' : toast.medal ? toast.medal.label + ' LAP' : toast.pb ? 'NEW BEST LAP' : 'LAP ' + toast.lap}</div>
          <div className="t2">{formatTime(toast.time, true)}</div>
        </div>
      )}
    </div>
  )
}
