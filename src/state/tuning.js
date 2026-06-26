import { create } from 'zustand'
import { TUNING } from '../game/config'

// All the live-tunable handling values, owned by the in-game Setup panel.
// The car reads these imperatively (useTuning.getState()) so dragging a slider
// never re-renders the scene.
const DEFAULTS = {
  engineForce: TUNING.engineForce,
  reverseForce: TUNING.reverseForce,
  brakeForce: TUNING.brakeForce,
  topSpeed: TUNING.topSpeed,
  throttleRate: TUNING.throttleRate,
  engineBrake: TUNING.engineBrake,
  maxSteer: TUNING.maxSteer,
  highSpeedSteer: TUNING.highSpeedSteer,
  steerLerp: TUNING.steerLerp,
  gripFront: TUNING.gripFront,
  gripRear: TUNING.gripRear,
  dirtGripMul: TUNING.dirtGripMul,
  slipFalloff: TUNING.slipFalloff,
  driftGrip: TUNING.driftGrip,
  powerSlide: TUNING.powerSlide,
  driftAssist: TUNING.driftAssist,
  wallStart: TUNING.wallStart,
  wallPush: TUNING.wallPush,
  wallBounce: TUNING.wallBounce,
}

export const TUNING_DEFAULTS = DEFAULTS

export const useTuning = create((set) => ({
  ...DEFAULTS,
  setParam: (k, v) => set({ [k]: v }),
  reset: () => set({ ...DEFAULTS }),
}))
