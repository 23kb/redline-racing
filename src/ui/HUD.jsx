import { useEffect, useRef, useState } from 'react'
import { useGame } from '../state/store'
import { telemetry, formatTime } from '../state/telemetry'
import { audio } from '../game/audio'
import { FREE_ROAM } from '../game/config'
import { Speedo } from './Speedo'
import { toggleRecording, lapState } from '../game/lapTimer'

export function HUD() {
  const phase = useGame((s) => s.phase)
  const lap = useGame((s) => s.lap)
  const lastLap = useGame((s) => s.lastLap)
  const bestLap = useGame((s) => s.bestLap)
  const pbFlash = useGame((s) => s.pbFlash)
  const toMenu = useGame((s) => s.toMenu)

  const curRef = useRef()
  const offRef = useRef()
  const posRef = useRef()
  const deltaRef = useRef()
  const [toast, setToast] = useState(null)
  const prevPb = useRef(pbFlash)

  // 60fps HUD refresh, driven imperatively from telemetry (no React re-render)
  useEffect(() => {
    let raf
    const tick = () => {
      if (curRef.current) curRef.current.textContent = formatTime(telemetry.currentLap, true)
      if (offRef.current) offRef.current.classList.toggle('on', telemetry.offTrack)
      if (posRef.current) {
        posRef.current.textContent = `X ${telemetry.x.toFixed(0)}   Z ${telemetry.z.toFixed(0)}   Y ${telemetry.y.toFixed(0)}` +
          (telemetry.offTrack ? '   • DIRT' : '')
      }
      // live delta vs best lap (set by lapTimer on each gate crossing)
      if (deltaRef.current) {
        const d = lapState.delta
        if (d == null) {
          deltaRef.current.textContent = ''
          deltaRef.current.className = 'delta'
        } else {
          deltaRef.current.textContent = (d <= 0 ? '−' : '+') + (Math.abs(d) / 1000).toFixed(2)
          deltaRef.current.className = 'delta ' + (d <= 0 ? 'up' : 'down')
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  // lap-complete toast + sound
  useEffect(() => {
    if (lap > 0 && lastLap != null) {
      const isPB = pbFlash !== prevPb.current
      prevPb.current = pbFlash
      setToast({ n: lap, time: lastLap, pb: isPB })
      if (isPB) audio.pb()
      else audio.lap()
      const id = setTimeout(() => setToast(null), 2600)
      return () => clearTimeout(id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lap])

  useEffect(() => {
    const onKey = (e) => {
      // don't hijack keys while the user is typing (name input etc.)
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return
      if (e.code === 'Escape') toMenu()
      if (e.code === 'KeyJ' && typeof window !== 'undefined' && window.__redlineRough) window.__redlineRough()
      if (e.code === 'KeyF' && typeof window !== 'undefined' && window.__redlineFalls) window.__redlineFalls()
      if (e.code === 'KeyL' && FREE_ROAM) toggleRecording()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toMenu])

  if (phase === 'menu') return null

  return (
    <div className="hud">
      <div className="hud-lap">LAP<b>{lap}</b></div>

      <div className="hud-laptime">
        <div className="cur" ref={curRef}>0:00.00</div>
        <div className="delta" ref={deltaRef} />
        <div className="row">
          <span>LAST <b>{lastLap != null ? formatTime(lastLap, true) : '—'}</b></span>
          <span className="pb">BEST <b>{bestLap != null ? formatTime(bestLap, true) : '—'}</b></span>
        </div>
      </div>

      <div className="hud-offtrack" ref={offRef}>OFF TRACK</div>

      <Speedo />

      <div className="hud-hints">
        <kbd>WASD</kbd> drive&nbsp;&nbsp; <kbd>Space</kbd> handbrake&nbsp;&nbsp; <kbd>R</kbd> reset&nbsp;&nbsp;
        {FREE_ROAM && <><kbd>L</kbd> map lap&nbsp;&nbsp;</>} <kbd>Esc</kbd> menu
      </div>

      {FREE_ROAM && (
        <div
          ref={posRef}
          style={{
            position: 'absolute', top: 64, left: 14, font: '600 12px ui-monospace, monospace',
            letterSpacing: '0.5px', color: '#9fd9c0', background: 'rgba(8,11,16,0.55)',
            padding: '4px 8px', borderRadius: 6, pointerEvents: 'none', whiteSpace: 'nowrap',
          }}
        >
          X 0   Z 0   Y 0
        </div>
      )}

      {toast && (
        <div className={'toast show' + (toast.pb ? ' pb' : '')}>
          <div className="t1">{toast.pb ? 'NEW BEST · LAP ' + toast.n : 'LAP ' + toast.n}</div>
          <div className="t2">{formatTime(toast.time, true)}</div>
        </div>
      )}
    </div>
  )
}
