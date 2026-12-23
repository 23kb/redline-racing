import { create } from 'zustand'
import { TUNING } from '../game/config'

// All the live-tunable handling values, owned by the in-game Setup panel. The physics step
// reads these imperatively (useTuning.getState()), so dragging a slider never re-renders the scene.
export const TUNING_DEFAULTS = TUNING

export const useTuning = create((set) => ({
  ...TUNING,
  setParam: (k, v) => set({ [k]: v }),
  reset: () => set({ ...TUNING }),
}))
