import { useEffect } from 'react'
import { useGame } from '../state/store'
import { isTyping, readGamepad } from '../game/input'
import { CAMERAS } from '../game/ChaseCamera'

// Every non-driving key in one place, plus pausing when the tab goes away.
export function Hotkeys() {
  const muted = useGame((s) => s.muted)
  const toggleMute = useGame((s) => s.toggleMute)
  const toggleSetup = useGame((s) => s.toggleSetup)

  useEffect(() => {
    const onKey = (e) => {
      if (isTyping() || e.repeat) return
      const g = useGame.getState()
      if (e.code === 'Escape') {
        if (g.leaderboardOpen) g.toggleLeaderboard()
        else if (g.setupOpen) g.toggleSetup()
        else g.setPaused(!g.paused)
      }
      if (e.code === 'KeyM') g.toggleMute()
      if (e.code === 'KeyP') g.toggleSetup()
      if (e.code === 'KeyT' && g.phase !== 'menu' && g.phase !== 'countdown') g.start()
      if (e.code === 'KeyC') g.setPref('camera', CAMERAS[(CAMERAS.indexOf(g.camera) + 1) % CAMERAS.length])
    }
    const onHide = () => { if (document.hidden) useGame.getState().setPaused(true) }
    let held = false
    const pad = setInterval(() => {
      const on = readGamepad().start
      if (on && !held) { const g = useGame.getState(); if (g.phase === 'racing') g.setPaused(!g.paused); else if (g.phase !== 'countdown' && g.playerName.trim()) g.start() }
      held = on
    }, 60)
    window.addEventListener('keydown', onKey)
    document.addEventListener('visibilitychange', onHide)
    return () => { clearInterval(pad); window.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onHide) }
  }, [])

  return (
    <div className="corner">
      <button className="icon-btn" onClick={toggleSetup} title="Car setup (P)">⚙</button>
      <button className="icon-btn" onClick={toggleMute} title="Mute (M)">{muted ? '🔇' : '🔊'}</button>
    </div>
  )
}
