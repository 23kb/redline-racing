import { useEffect } from 'react'
import { useGame } from '../state/store'

export function MuteButton() {
  const muted = useGame((s) => s.muted)
  const toggleMute = useGame((s) => s.toggleMute)

  useEffect(() => {
    const onKey = (e) => { if (e.code === 'KeyM') toggleMute() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleMute])

  return (
    <button className="icon-btn mute" onClick={toggleMute} title="Mute (M)">
      {muted ? '🔇' : '🔊'}
    </button>
  )
}
