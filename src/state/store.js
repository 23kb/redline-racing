import { create } from 'zustand'
import { submitScore } from './leaderboard'

const BEST_KEY = 'redline.bestLap.v1'
const NAME_KEY = 'redline.playerName.v1'
const loadBest = () => {
  try {
    const v = Number(localStorage.getItem(BEST_KEY))
    return v > 0 ? v : null
  } catch {
    return null
  }
}
const loadName = () => {
  try {
    return localStorage.getItem(NAME_KEY) || ''
  } catch {
    return ''
  }
}

// Infrequent, "discrete" game state. Lives in React/zustand because changes are rare
// (start, lap complete, mute) and the UI should re-render on them.
export const useGame = create((set, get) => ({
  phase: 'menu', // 'menu' | 'countdown' | 'racing'
  lap: 0,
  lastLap: null, // ms
  bestLap: loadBest(), // ms, persisted across reloads
  pbFlash: 0, // bumps when a personal best is set (drives the toast)
  muted: false,
  setupOpen: false,
  leaderboardOpen: false,
  playerName: loadName(), // persisted; shown on the leaderboard
  resetNonce: 0, // bump -> Car respawns to the start line

  start: () => set({ phase: 'countdown', lap: 0, lastLap: null }),
  go: () => set({ phase: 'racing' }),
  toMenu: () => set({ phase: 'menu' }),
  toggleMute: () => set((s) => ({ muted: !s.muted })),
  toggleSetup: () => set((s) => ({ setupOpen: !s.setupOpen })),
  toggleLeaderboard: () => set((s) => ({ leaderboardOpen: !s.leaderboardOpen })),
  setPlayerName: (name) => {
    const n = name.slice(0, 24)
    try { localStorage.setItem(NAME_KEY, n) } catch {}
    set({ playerName: n })
  },
  respawn: () => set((s) => ({ resetNonce: s.resetNonce + 1 })),

  completeLap: (timeMs) => {
    const { bestLap, lap, playerName } = get()
    const isPB = bestLap == null || timeMs < bestLap
    if (isPB) {
      try { localStorage.setItem(BEST_KEY, String(Math.round(timeMs))) } catch {}
      // push a personal best to the global leaderboard (fails soft if Supabase isn't set up)
      if (playerName) submitScore(playerName, timeMs)
    }
    set((s) => ({
      lap: lap + 1,
      lastLap: timeMs,
      bestLap: isPB ? timeMs : bestLap,
      pbFlash: isPB ? s.pbFlash + 1 : s.pbFlash,
    }))
    return isPB
  },
}))
