import { useEffect } from 'react'
import { useGame } from '../state/store'

export function SetupButton() {
  const toggle = useGame((s) => s.toggleSetup)
  useEffect(() => {
    const onKey = (e) => {
      // don't hijack keys while the user is typing (name input etc.)
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return
      if (e.code === 'KeyP') toggle()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggle])

  return (
    <button className="icon-btn setup-btn" onClick={toggle} title="Car setup (P)">
      ⚙
    </button>
  )
}
