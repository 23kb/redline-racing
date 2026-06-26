import { useEffect, useState } from 'react'
import { useGame } from '../state/store'
import { audio } from '../game/audio'

// Runs the 3-2-1-GO sequence, then flips the game into 'racing'.
export function Countdown() {
  const phase = useGame((s) => s.phase)
  const go = useGame((s) => s.go)
  const [n, setN] = useState(null)

  useEffect(() => {
    if (phase !== 'countdown') {
      setN(null)
      return
    }
    const timers = []
    setN(3); audio.tick()
    timers.push(setTimeout(() => { setN(2); audio.tick() }, 800))
    timers.push(setTimeout(() => { setN(1); audio.tick() }, 1600))
    timers.push(setTimeout(() => { setN(0); audio.go(); go() }, 2400)) // 0 => GO, start racing
    timers.push(setTimeout(() => setN(null), 3200))
    return () => timers.forEach(clearTimeout)
  }, [phase, go])

  if (n === null) return null
  return (
    <div className="countdown">
      <span key={n} className={n === 0 ? 'go' : ''}>
        {n === 0 ? 'GO' : n}
      </span>
    </div>
  )
}
