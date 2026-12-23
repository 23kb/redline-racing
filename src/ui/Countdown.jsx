import { useEffect, useState } from 'react'
import { useGame } from '../state/store'
import { audio } from '../game/audio'

// Three red lights, then green. Flips the game into 'racing'.
export function Countdown() {
  const phase = useGame((s) => s.phase)
  const go = useGame((s) => s.go)
  const [n, setN] = useState(null) // 0..3 reds lit, 4 = green

  useEffect(() => {
    if (phase !== 'countdown') {
      if (phase === 'menu') setN(null)
      return
    }
    setN(0)
    const timers = [1, 2, 3].map((k) => setTimeout(() => { setN(k); audio.tick() }, 700 + k * 700))
    timers.push(setTimeout(() => { setN(4); audio.go(); go() }, 3500))
    return () => { if (useGame.getState().phase !== 'racing') timers.forEach(clearTimeout) }
  }, [phase, go])

  useEffect(() => {
    if (n !== 4) return
    const id = setTimeout(() => setN(null), 1100)
    return () => clearTimeout(id)
  }, [n])

  if (n === null) return null
  return (
    <div className={'lights' + (n === 4 ? ' green' : '')}>
      {[1, 2, 3].map((k) => <i key={k} className={n >= k ? 'lit' : ''} />)}
    </div>
  )
}
