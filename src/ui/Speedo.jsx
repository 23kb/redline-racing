import { useEffect, useMemo, useRef } from 'react'
import { telemetry } from '../state/telemetry'
import { TUNING } from '../game/config'

// APEX-style analogue gauge: a 270° arc with a sweeping needle for speed, an RPM fill
// arc that colours cyan→amber→red as it climbs, and a digital km/h + gear in the middle.
// Driven imperatively from telemetry on its own rAF loop (no React re-render), same as the
// rest of the HUD.
const CX = 100
const CY = 102
const R = 82 // rpm arc radius
const START = 135 // sweep start angle (deg, SVG y-down): lower-left
const SWEEP = 270 // total sweep to lower-right, gap at the bottom
const MAX_KMH = Math.ceil((TUNING.topSpeed * 1.1) / 20) * 20 // headroom above top speed, rounded to 20

const rad = (d) => (d * Math.PI) / 180
const polar = (r, deg) => [CX + r * Math.cos(rad(deg)), CY + r * Math.sin(rad(deg))]
function arc(r, a0, a1) {
  const [x0, y0] = polar(r, a0)
  const [x1, y1] = polar(r, a1)
  const large = a1 - a0 > 180 ? 1 : 0
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`
}

export function Speedo() {
  const needleRef = useRef()
  const rpmRef = useRef()
  const valRef = useRef()
  const gearRef = useRef()

  // static geometry, built once
  const { trackD, fillD, ticks } = useMemo(() => {
    const track = arc(R, START, START + SWEEP)
    const t = []
    for (let kmh = 0; kmh <= MAX_KMH; kmh += 20) {
      const a = START + (kmh / MAX_KMH) * SWEEP
      const [ox, oy] = polar(R - 4, a)
      const [ix, iy] = polar(R - 13, a)
      t.push({ ox, oy, ix, iy, major: kmh % 40 === 0 })
    }
    return { trackD: track, fillD: track, ticks: t }
  }, [])

  useEffect(() => {
    let raf
    const tick = () => {
      const sp = telemetry.speed
      // needle: 0 at START, full sweep at MAX_KMH
      const t = Math.max(0, Math.min(1, sp / MAX_KMH))
      if (needleRef.current) needleRef.current.setAttribute('transform', `rotate(${(t * SWEEP).toFixed(1)} ${CX} ${CY})`)
      // rpm fill arc: pathLength is normalised to 1, so dasharray = "<rpm> 1"
      const rpm = Math.max(0, Math.min(1, telemetry.rpm))
      if (rpmRef.current) {
        rpmRef.current.setAttribute('stroke-dasharray', `${rpm.toFixed(3)} 1`)
        rpmRef.current.setAttribute('stroke', rpm > 0.88 ? 'var(--red)' : rpm > 0.66 ? 'var(--amber)' : 'var(--cyan)')
      }
      if (valRef.current) valRef.current.textContent = Math.round(sp)
      if (gearRef.current) gearRef.current.textContent = telemetry.gear < 0 ? 'R' : telemetry.gear
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <div className="hud-gauge">
      <svg viewBox="0 0 200 200" width="196" height="196">
        <circle cx={CX} cy={CY} r="96" fill="rgba(8,9,13,0.58)" />
        {/* track + rpm fill */}
        <path d={trackD} fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="6" strokeLinecap="round" />
        <path
          ref={rpmRef}
          d={fillD}
          fill="none"
          stroke="var(--cyan)"
          strokeWidth="6"
          strokeLinecap="round"
          pathLength="1"
          strokeDasharray="0 1"
          style={{ filter: 'drop-shadow(0 0 4px currentColor)' }}
        />
        {/* tick marks */}
        {ticks.map((k, i) => (
          <line
            key={i}
            x1={k.ix.toFixed(2)} y1={k.iy.toFixed(2)} x2={k.ox.toFixed(2)} y2={k.oy.toFixed(2)}
            stroke={k.major ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.22)'}
            strokeWidth={k.major ? 2 : 1.2}
          />
        ))}
        {/* needle (drawn at START, rotated by speed) */}
        <g ref={needleRef} transform={`rotate(0 ${CX} ${CY})`}>
          <line
            x1={CX} y1={CY} x2={polar(R - 16, START)[0].toFixed(2)} y2={polar(R - 16, START)[1].toFixed(2)}
            stroke="var(--red)" strokeWidth="3" strokeLinecap="round"
            style={{ filter: 'drop-shadow(0 0 5px var(--red))' }}
          />
        </g>
        <circle cx={CX} cy={CY} r="6" fill="var(--ink)" />
        {/* digital readout */}
        <text ref={valRef} x={CX} y={CY + 44} textAnchor="middle" className="hud-gauge-val">0</text>
        <text x={CX} y={CY + 60} textAnchor="middle" className="hud-gauge-unit">KM/H</text>
        <text ref={gearRef} x={CX} y={CY - 18} textAnchor="middle" className="hud-gauge-gear">1</text>
      </svg>
    </div>
  )
}
