import { useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGame } from '../state/store'

const STEPS = [0.6, 0.75, 0.9, 1, 1.25, 1.5, 2]

// Holds the frame rate by trading resolution, one step at a time. A cut that doesn't raise the
// frame rate is undone: then the limit is the display or the browser, not the graphics card.
export function AutoQuality() {
  const setDpr = useThree((s) => s.setDpr)
  const top = Math.min(window.devicePixelRatio || 1, 2)
  const st = useMemo(() => ({ t: 0, n: 0, i: 3, max: Math.max(3, STEPS.findLastIndex((s) => s <= top)), good: 0, bad: 0, before: 0, capped: 0 }), [top])
  useFrame((_, dt) => {
    if (document.hidden || dt > 0.25) { st.t = st.n = 0; return }
    st.t += dt
    if (++st.n < 20 || st.t < 1) return
    const fps = st.n / st.t
    st.t = st.n = 0
    if (st.before) { // the second after a cut: did it help?
      const helped = fps > st.before * 1.07
      st.before = 0
      if (!helped) { st.capped = fps; setDpr(STEPS[++st.i]); return }
      st.max = st.i // don't bounce back up to what was too much
    }
    st.good = fps > 57 ? st.good + 1 : 0
    st.bad = fps < 48 && fps < st.capped * 0.85 + (st.capped ? 0 : 99) ? st.bad + 1 : 0
    if (st.bad >= 2) {
      st.bad = 0
      const g = useGame.getState()
      if (st.i === 1 && g.autoQuality && g.quality === 'high') { // full resolution without effects beats a blur with them
        useGame.setState({ quality: 'low' })
        setDpr(STEPS[st.i = st.max = 3])
      } else if (st.i > 0) { st.before = fps; setDpr(STEPS[--st.i]) }
    } else if (st.good >= 6 && st.i < st.max) {
      st.good = 0
      setDpr(STEPS[++st.i])
    }
  })
  return null
}
