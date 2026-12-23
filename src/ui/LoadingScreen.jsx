import { useEffect, useState } from 'react'
import { useProgress } from '@react-three/drei'
import { useGame } from '../state/store'

// Full-screen loader shown while the GLBs + HDRI stream in (~11MB first visit).
// Reads drei's global loading progress (tracks three's loaders — laguna.glb, car.glb,
// sky.hdr). Fades out when done; a safety timer guarantees it can never trap the user.
export function LoadingScreen() {
  const { progress, errors } = useProgress()
  const ready = useGame((s) => s.ready)
  const [faded, setFaded] = useState(false)
  const done = ready || errors.length > 0

  useEffect(() => {
    if (!done) return
    const id = setTimeout(() => setFaded(true), 450) // let 100% register before the fade
    return () => clearTimeout(id)
  }, [done])

  useEffect(() => {
    const id = setTimeout(() => setFaded(true), 30000) // stuck-loader escape hatch
    return () => clearTimeout(id)
  }, [])

  if (faded) return null
  return (
    <div className={'loading' + (done ? ' done' : '')}>
      <div className="loading-title"><span className="x">RED</span>LINE</div>
      <div className="loading-bar">
        <div className="loading-fill" style={{ width: `${Math.min(100, Math.round(progress))}%` }} />
      </div>
      <div className="loading-pct">{Math.min(100, Math.round(progress))}%</div>
    </div>
  )
}
