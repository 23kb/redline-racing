import { useEffect, useRef } from 'react'

const KEYMAP = {
  KeyW: 'forward', ArrowUp: 'forward',
  KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  Space: 'handbrake',
  KeyR: 'reset',
}

// Returns a stable ref holding the current pressed-state of each action.
// Read it inside the physics step — never causes a re-render.
export function useKeyboard() {
  const controls = useRef({
    forward: false, back: false, left: false, right: false,
    handbrake: false, reset: false,
  })

  useEffect(() => {
    const apply = (code, val) => {
      const action = KEYMAP[code]
      if (action) controls.current[action] = val
    }
    const onDown = (e) => {
      if (KEYMAP[e.code]) {
        if (e.code === 'Space') e.preventDefault() // stop page scroll
        if (e.repeat) return
        apply(e.code, true)
      }
    }
    const onUp = (e) => { if (KEYMAP[e.code]) apply(e.code, false) }
    const onBlur = () => {
      // release everything if the window loses focus (prevents "stuck throttle")
      for (const k of Object.keys(controls.current)) controls.current[k] = false
    }
    window.addEventListener('keydown', onDown)
    window.addEventListener('keyup', onUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onDown)
      window.removeEventListener('keyup', onUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  return controls
}
