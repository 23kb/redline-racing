import { useEffect } from 'react'
import { audio } from '../game/audio'
import { useGame } from '../state/store'

// Owns the audio lifecycle: unlocks on first user gesture (autoplay policy),
// mirrors the mute flag, and ticks the engine/skid synthesis every frame.
export function GameAudio() {
  const muted = useGame((s) => s.muted)

  useEffect(() => {
    audio.setMuted(muted)
  }, [muted])

  useEffect(() => {
    const unlock = () => audio.init()
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })

    let raf
    const tick = () => {
      audio.update()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  return null
}
