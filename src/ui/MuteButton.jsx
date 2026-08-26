import { useEffect } from 'react'
import { useGame } from '../state/store'

export function MuteButton() {
  const muted = useGame((s) => s.muted)
  const toggleMute = useGame((s) => s.toggleMute)

  useEffect(() => {
    const onKey = (e) => {
      // don't hijack keys while the user is typing (name input etc.)
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return
      if (e.code === 'KeyM') toggleMute()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleMute])

  return (
    <button className="icon-btn mute" onClick={toggleMute} title="Mute (M)">
      {muted ? '🔇' : '🔊'}
    </button>
  )
}
