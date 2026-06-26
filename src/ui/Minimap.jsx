import { useEffect, useRef } from 'react'
import { useGame } from '../state/store'
import { telemetry } from '../state/telemetry'
import { lapState } from '../game/lapTimer'

const SIZE = 148
const PAD = 14

// Free-roam minimap, drawn from the traced Laguna centreline (Phase C). The centreline can
// appear/change at runtime (recording with L), so the path is rebuilt imperatively whenever
// lapState.version bumps — no React re-render in the 60fps loop.
export function Minimap() {
  const phase = useGame((s) => s.phase)
  const pathRef = useRef()
  const startRef = useRef()
  const dotRef = useRef()
  const recRef = useRef()
  const hintRef = useRef()
  const mapRef = useRef(null)
  const sigRef = useRef(-1)

  useEffect(() => {
    let raf
    const tick = () => {
      // rebuild the track path only when the centreline changes — but ONLY once the SVG actually
      // exists (the component returns null on the menu, so refs are null then; rebuilding there would
      // consume the version change and never draw once we're in-game).
      if (pathRef.current && sigRef.current !== lapState.version) {
        sigRef.current = lapState.version
        const c = lapState.centreline
        if (c.length >= 3) {
          let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
          for (const [x, z] of c) {
            if (x < minX) minX = x; if (x > maxX) maxX = x
            if (z < minZ) minZ = z; if (z > maxZ) maxZ = z
          }
          const inner = SIZE - 2 * PAD
          const scale = inner / Math.max(maxX - minX, maxZ - minZ, 1)
          const ox = PAD + (inner - (maxX - minX) * scale) / 2
          const oz = PAD + (inner - (maxZ - minZ) * scale) / 2
          const map = (x, z) => [ox + (x - minX) * scale, oz + (z - minZ) * scale]
          mapRef.current = map
          let d = ''
          c.forEach(([x, z], i) => {
            const [px, py] = map(x, z)
            d += (i === 0 ? 'M' : 'L') + px.toFixed(1) + ' ' + py.toFixed(1)
          })
          d += 'Z'
          if (pathRef.current) pathRef.current.setAttribute('d', d)
          if (startRef.current) {
            const [sx, sy] = map(c[0][0], c[0][1])
            startRef.current.setAttribute('cx', sx.toFixed(1))
            startRef.current.setAttribute('cy', sy.toFixed(1))
            startRef.current.style.display = ''
          }
          if (hintRef.current) hintRef.current.style.display = 'none'
        } else {
          mapRef.current = null
          if (pathRef.current) pathRef.current.setAttribute('d', '')
          if (startRef.current) startRef.current.style.display = 'none'
          if (hintRef.current) hintRef.current.style.display = ''
        }
      }
      // car dot
      const m = mapRef.current
      if (m && dotRef.current) {
        const [px, py] = m(telemetry.x, telemetry.z)
        dotRef.current.setAttribute('cx', px.toFixed(1))
        dotRef.current.setAttribute('cy', py.toFixed(1))
        dotRef.current.style.display = ''
      } else if (dotRef.current) {
        dotRef.current.style.display = 'none'
      }
      // recording indicator
      if (recRef.current) recRef.current.style.display = lapState.recording ? '' : 'none'
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  if (phase === 'menu') return null

  return (
    <div className="minimap">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE}>
        <path ref={pathRef} d="" fill="none" stroke="rgba(255,255,255,0.32)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        <circle ref={startRef} cx="0" cy="0" r="3" fill="#36e0ff" style={{ display: 'none' }} />
        <circle ref={dotRef} cx="0" cy="0" r="4.2" fill="#ff2e3e" stroke="#fff" strokeWidth="1.3" style={{ display: 'none' }} />
        <text ref={hintRef} x={SIZE / 2} y={SIZE / 2 - 4} textAnchor="middle" fill="rgba(255,255,255,0.5)" style={{ font: '600 9px var(--hud-font, sans-serif)', letterSpacing: '1px' }}>
          PRESS L TO MAP
        </text>
        <g ref={recRef} style={{ display: 'none' }}>
          <circle cx="14" cy="14" r="4" fill="#ff2e3e" />
          <text x="22" y="17" fill="#ff5a67" style={{ font: '700 9px var(--hud-font, sans-serif)', letterSpacing: '1px' }}>REC</text>
        </g>
      </svg>
    </div>
  )
}
