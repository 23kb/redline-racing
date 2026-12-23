import { useEffect, useMemo, useRef } from 'react'
import { useGame } from '../state/store'
import { course, race, RIVALS } from '../game/session'

const SIZE = 168, PAD = 14

// Track outline from the measured centreline, with every car on it.
export function Minimap() {
  const phase = useGame((s) => s.phase)
  const dots = useRef([])
  const on = phase === 'racing' || phase === 'countdown'

  const { d, start, map } = useMemo(() => {
    const xs = course.pts.map((p) => p.x), zs = course.pts.map((p) => p.z)
    const x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, h = Math.max(...zs) - z0
    const k = (SIZE - PAD * 2) / Math.max(w, h)
    const map = (x, z) => [(PAD + (x - x0) * k + (SIZE - PAD * 2 - w * k) / 2).toFixed(1), (PAD + (z - z0) * k + (SIZE - PAD * 2 - h * k) / 2).toFixed(1)]
    const d = course.pts.filter((_, i) => i % 3 === 0).map((p, i) => (i ? 'L' : 'M') + map(p.x, p.z).join(' ')).join('') + 'Z'
    const a = course.pts[0], n = 55
    return { d, map, start: [map(a.x - a.tz * n, a.z + a.tx * n), map(a.x + a.tz * n, a.z - a.tx * n)] }
  }, [])

  useEffect(() => {
    if (!on) return
    let raf
    const tick = () => {
      raf = requestAnimationFrame(tick)
      dots.current.forEach((n, id) => {
        const c = race.cars.find((e) => e.id === id)
        n?.setAttribute('visibility', c ? 'visible' : 'hidden')
        if (!c) return
        const [x, y] = map(c.pos.x, c.pos.z)
        n.setAttribute('cx', x)
        n.setAttribute('cy', y)
      })
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [on, map])

  if (!on) return null
  return (
    <div className="minimap">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE}>
        <path d={d} fill="none" stroke="rgba(8,10,14,0.75)" strokeWidth="7" strokeLinejoin="round" />
        <path d={d} fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="2.6" strokeLinejoin="round" />
        <line x1={start[0][0]} y1={start[0][1]} x2={start[1][0]} y2={start[1][1]} stroke="#fff" strokeWidth="2" />
        {RIVALS.map((r, i) => <circle key={i} ref={(n) => { dots.current[i + 1] = n }} r="3.6" fill={r.color} stroke="#0a0a0c" strokeWidth="1" />)}
        <circle ref={(n) => { dots.current[0] = n }} r="5" fill="#ff2e3e" stroke="#fff" strokeWidth="1.6" />
      </svg>
    </div>
  )
}
