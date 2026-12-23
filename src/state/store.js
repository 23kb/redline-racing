import { create } from 'zustand'
import { submitScore } from './leaderboard'
import { FREE_ROAM } from '../game/config'
import { begin, race } from '../game/session'

// v2: the track is full size and runs the right way round now, so older lap times don't compare
const BEST_KEY = FREE_ROAM ? 'redline.bestLap.v2' : 'redline.bestLap.spline.v2'
const NAME_KEY = 'redline.playerName.v1'
const PREFS_KEY = 'redline.prefs.v1'
let jevBest = null // session-only best for the Jev driver

const read = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback } catch { return fallback } }
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* private mode */ } }
const loadName = () => { try { return localStorage.getItem(NAME_KEY) || '' } catch { return '' } }

const PREFS = { mode: 'race', laps: 3, difficulty: 'medium', carColor: '#c8102e', camera: 'chase', autoQuality: true, quality: 'high' }

const prefs = read(PREFS_KEY, {})
if (prefs.autoQuality !== false) prefs.quality = 'high' // Auto starts high and works it out again

// Infrequent, "discrete" game state. Lives in React/zustand because changes are rare
// (start, lap complete, mute) and the UI should re-render on them.
export const useGame = create((set, get) => ({
  phase: 'menu', // 'menu' | 'countdown' | 'racing' | 'finished'
  paused: false,
  ready: false, // track and cars are in
  ...PREFS,
  ...prefs,
  lap: 0, // laps completed this session
  lastLap: null, // ms
  lastValid: true,
  bestLap: read(BEST_KEY, null), // ms, persisted across reloads
  pbFlash: 0, // bumps when a personal best is set (drives the toast)
  results: null,
  muted: false,
  setupOpen: false,
  leaderboardOpen: false,
  playerName: loadName(), // persisted; shown on the leaderboard

  setPref: (k, v) => {
    set({ [k]: v })
    const s = get()
    write(PREFS_KEY, Object.fromEntries(Object.keys(PREFS).map((p) => [p, s[p]])))
  },
  start: () => {
    const { ready, mode, laps, difficulty } = get()
    if (!ready) return
    set({ phase: 'countdown', paused: false, lap: 0, lastLap: null, results: null, setupOpen: false })
    begin(mode, { laps, difficulty })
  },
  go: () => { race.green(); set({ phase: 'racing' }) },
  finish: (results) => set({ phase: 'finished', results }),
  toMenu: () => { set({ phase: 'menu', paused: false, results: null, setupOpen: false }); begin('attract') },
  setPaused: (paused) => { if (get().phase === 'racing') set({ paused }) },
  toggleMute: () => set((s) => ({ muted: !s.muted })),
  toggleSetup: () => set((s) => ({ setupOpen: !s.setupOpen })),
  toggleLeaderboard: () => set((s) => ({ leaderboardOpen: !s.leaderboardOpen })),
  setPlayerName: (name) => {
    const n = name.slice(0, 24)
    try { localStorage.setItem(NAME_KEY, n) } catch { /* private mode */ }
    set({ playerName: n })
  },

  completeLap: (timeMs, valid = true) => {
    const { bestLap, lap, playerName } = get()
    // Jev's laps post to the board as "Jev" (its own best only) and never touch the saved PB
    if (globalThis.__jevDriving === true) {
      // the board is Laguna lap times; a circuit lap would post a fake 0:26
      if (FREE_ROAM && valid && (jevBest == null || timeMs < jevBest)) {
        jevBest = timeMs
        submitScore('Jev', timeMs)
      }
      set({ lap: lap + 1, lastLap: timeMs, lastValid: valid })
      return false
    }
    const isPB = valid && (bestLap == null || timeMs < bestLap)
    if (isPB) {
      write(BEST_KEY, Math.round(timeMs))
      // push a personal best to the global leaderboard (fails soft if Supabase isn't set up)
      if (FREE_ROAM && playerName) submitScore(playerName, timeMs)
    }
    set((s) => ({
      lap: lap + 1,
      lastLap: timeMs,
      lastValid: valid,
      bestLap: isPB ? timeMs : bestLap,
      pbFlash: isPB ? s.pbFlash + 1 : s.pbFlash,
    }))
    return isPB
  },
}))
