// The one live session, shared by the 3D scene, HUD, minimap, audio and the Jev driver.
// Mutable on purpose: it changes every physics tick and must never re-render React.
import { FREE_ROAM, TUNING } from './config'
import { buildCourse } from './course'
import { createRace, DIFFICULTY } from './race'
import { LAGUNA } from './courseData'
import { SAMPLES, HALF_WIDTH } from './trackPath'

export const course = FREE_ROAM
  ? buildCourse(LAGUNA, { name: 'Laguna Seca' })
  : buildCourse(SAMPLES.map((s) => [s.x, 0, s.z, HALF_WIDTH, HALF_WIDTH]), { name: 'the circuit' })

export const race = createRace(course)

export const RIVALS = [
  { name: 'Vega', color: '#f2b705', skill: 1 },
  { name: 'Mori', color: '#1fa2ff', skill: 0.988 },
  { name: 'Brandt', color: '#e9edf2', skill: 0.976 },
  { name: 'Okoro', color: '#19b36b', skill: 0.964 },
  { name: 'Silva', color: '#ff6a13', skill: 0.952 },
]

export const session = {
  entries: [], // every car body, player first; filled as they mount
  player: null,
  surfaceOf: null, // set by LagunaTrack once the collider is in
  ghost: null, // { time, trace } best time-trial lap
  ready: false,
}

const GHOST_KEY = FREE_ROAM ? 'redline.ghost.v2' : 'redline.ghost.spline.v2'
try { session.ghost = JSON.parse(localStorage.getItem(GHOST_KEY)) } catch { /* no ghost yet */ }
export function saveGhost(time, trace) {
  const rows = trace.map((r) => r.map((v, i) => +v.toFixed(i < 5 ? 2 : 4)))
  session.ghost = { time, trace: rows }
  try { localStorage.setItem(GHOST_KEY, JSON.stringify(session.ghost)) } catch { /* storage full: keep it for this visit */ }
}

export function begin(mode, { laps = 3, difficulty = 'medium' } = {}) {
  if (!session.ready) return
  const cars = mode === 'trial' ? [session.player] : session.entries
  for (const e of session.entries) {
    e.active = cars.includes(e)
    e.veh.body.setEnabled(e.active)
    if (!e.active) e.veh.body.setTranslation({ x: 0, y: -500 - e.id * 10, z: 0 }, false)
  }
  race.cars = cars
  session.player.bestTrace = mode === 'trial' ? session.ghost?.trace ?? null : null
  race.start({ mode, laps, pace: mode === 'attract' ? 0.92 : DIFFICULTY[difficulty].pace })
}

export { TUNING as AI_TUNING }
