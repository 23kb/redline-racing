import { useEffect } from 'react'
import { audio } from '../game/audio'
import { useGame } from '../state/store'
import { race, session } from '../game/session'
import { IDLE, REDLINE } from '../game/vehicle'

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
      const { phase, paused } = useGame.getState()
      audio.setQuiet(phase === 'menu' || paused)
      audio.update()
      rival()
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

function rival() {
  const me = session.player
  let near = null, best = 70
  for (const c of race.cars) {
    if (c === me || !me) continue
    const d = Math.hypot(c.pos.x - me.pos.x, c.pos.z - me.pos.z)
    if (d < best) { best = d; near = c }
  }
  if (!near) return audio.setRival(0, 0, 0)
  const dx = near.pos.x - me.pos.x, dz = near.pos.z - me.pos.z
  const right = (-dx * Math.cos(me.heading) + dz * Math.sin(me.heading)) / Math.max(4, best)
  audio.setRival(0.5 / (1 + Math.pow(best / 9, 2)), (near.veh.rpm - IDLE) / (REDLINE - IDLE), Math.max(-0.8, Math.min(0.8, right)))
}
