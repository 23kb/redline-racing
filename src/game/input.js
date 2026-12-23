import { useEffect, useRef } from 'react'

const KEYMAP = {
  KeyW: 'forward', ArrowUp: 'forward',
  KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  Space: 'handbrake',
  KeyR: 'reset',
}

export const isTyping = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')

// Returns a stable ref holding the current pressed-state of each action.
// Read it inside the physics step — never causes a re-render.
export function useKeyboard() {
  const controls = useRef({
    forward: false, back: false, left: false, right: false,
    handbrake: false, reset: false,
  })

  useEffect(() => {
    const onDown = (e) => {
      if (!KEYMAP[e.code] || isTyping()) return
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault() // stop page scroll
      if (!e.repeat) controls.current[KEYMAP[e.code]] = true
    }
    const onUp = (e) => { if (KEYMAP[e.code]) controls.current[KEYMAP[e.code]] = false }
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

// Standard-layout gamepad: triggers for pedals, left stick to steer, A = handbrake, Y = reset.
const pad = { on: false, throttle: 0, brake: 0, steer: 0, handbrake: false, reset: false, start: false }
export function readGamepad() {
  const g = [...(navigator.getGamepads?.() || [])].find((p) => p?.connected && p.mapping === 'standard')
  pad.on = !!g
  if (!g) return pad
  const x = g.axes[0] || 0, dead = 0.08
  const a = Math.abs(x) < dead ? 0 : (Math.abs(x) - dead) / (1 - dead)
  pad.steer = -Math.sign(x) * Math.pow(a, 1.5) // + = left; softer near the centre
  pad.throttle = g.buttons[7]?.value || 0
  pad.brake = g.buttons[6]?.value || 0
  pad.handbrake = !!g.buttons[0]?.pressed
  pad.reset = !!g.buttons[3]?.pressed
  pad.start = !!g.buttons[9]?.pressed
  return pad
}
