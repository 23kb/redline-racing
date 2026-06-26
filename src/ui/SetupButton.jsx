import { useEffect } from 'react'
import { useGame } from '../state/store'

export function SetupButton() {
  const toggle = useGame((s) => s.toggleSetup)
  useEffect(() => {
    const onKey = (e) => { if (e.code === 'KeyP') toggle() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggle])

  return (
    <button className="icon-btn setup-btn" onClick={toggle} title="Car setup (P)">
      ⚙
    </button>
  )
}
