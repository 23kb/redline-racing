import { telemetry } from '../state/telemetry.js' // explicit .js so headless node tests can import this module

// Phase C — lap timing for the REAL Laguna track (free-roam). The old spline-based timing
// died with the procedural track, so this rebuilds it from a centreline traced by DRIVING.
//
// Flow: press L in-game to start recording, drive one full lap on the racing line, press L
// again to stop. The driven path becomes the centreline; it's saved to localStorage (so it
// survives reloads) and console-dumped so it can be baked permanently into BAKED_CENTRELINE.
// From the centreline we drop ordered "gates" (web-racing's pattern): you must pass near the
// current gate to advance; reaching the start/finish gate again completes the lap.

const LS_KEY = 'redline.centreline.v1'
const BEST_SPLITS_KEY = 'redline.bestSplits.v1'

// Best-lap gate splits, for the live "+/-" delta readout. Stored with the centreline
// version they were driven on — a re-traced centreline (different gates) invalidates them.
function loadBestSplits() {
  try {
    const v = JSON.parse(localStorage.getItem(BEST_SPLITS_KEY) || 'null')
    return v && Array.isArray(v.splits) && typeof v.version === 'number' ? v : null
  } catch {
    return null
  }
}

// Baked Laguna centreline (world XZ pairs). Empty until a recorded lap is pasted here.
// While empty, a lap recorded into localStorage is used instead.
// Baked from a user-recorded full lap (2026-06-26): 417 points → 70 gates, proper Laguna outline.
const BAKED_CENTRELINE = [[148.1,31.2],[144.3,29.9],[140.3,28.8],[136.3,28.3],[132.2,28],[128,27.9],[123.8,27.9],[119.7,28.3],[115.4,28.7],[111.2,28.9],[106.9,29.1],[102.8,29.2],[98.6,29.3],[94.3,29.5],[90.3,30],[86.3,30.6],[82.1,31.3],[77.9,31.9],[73.6,32.2],[69.4,32.3],[65.2,32.4],[61.2,32.4],[57.2,33.4],[53.7,35.5],[50.4,38],[47.3,40.9],[45,44.5],[43.2,48.4],[41.8,52.4],[40.5,56.3],[39.3,60.3],[38.2,64.2],[37.3,68.2],[36.6,72.4],[35.6,76.7],[34.5,81],[33.4,85],[32.5,89.1],[31.8,93.3],[31,97.6],[29.9,101.9],[28.8,105.8],[27.6,109.6],[26.4,113.5],[25.1,117.5],[23.8,121.5],[22.5,125.5],[21.1,129.6],[19.8,133.7],[18.5,137.5],[17.2,141.3],[16,145.2],[15.2,149.2],[15.3,153.3],[16.1,157.4],[17.3,161.2],[19.2,164.7],[21.7,167.8],[24.9,170.7],[28.4,172.9],[32.3,174],[36.4,174.9],[40.6,175.9],[44.6,176.8],[48.8,177.5],[53.1,178.1],[57.1,178.5],[61.2,179],[65.3,179.4],[69.6,179.8],[73.9,180.3],[78.3,180.7],[82.7,181.1],[86.8,181.2],[90.9,181.1],[95,180.8],[99.1,180],[103.2,178.9],[107.2,177.7],[111.4,176.6],[115.6,175.6],[119.7,174.7],[123.9,173.9],[127.9,173.1],[131.9,172.4],[136,171.8],[140,171.7],[143.8,173],[146.8,175.7],[149.1,179.1],[150.8,182.8],[151.8,186.9],[152.2,191.1],[152.4,195.1],[152.4,199.2],[151.4,203.3],[149.3,207],[146.1,209.5],[142.2,210.6],[138,210.6],[133.8,211.1],[129.6,211.5],[125.6,211.8],[121.4,211.9],[117.2,212],[112.9,212.1],[108.7,212.2],[104.4,212.3],[100.3,212.4],[96.1,212.4],[91.8,212.2],[87.5,212],[83.4,212],[79.3,212.1],[75.1,212],[70.8,211.7],[66.5,211.3],[62.1,210.9],[57.7,210.3],[53.7,209.9],[49.7,209.4],[45.6,208.9],[41.5,208.3],[37.5,207.5],[33.5,206.5],[29.5,205.4],[25.5,204.2],[21.4,203],[17.5,201.6],[13.6,199.9],[9.7,198],[6,196],[2.2,193.9],[-1.8,192.1],[-5.9,190.7],[-10,189.4],[-14.1,187.9],[-18.2,186.3],[-22.3,184.6],[-26.2,182.6],[-29.9,180.3],[-33.5,177.7],[-37.2,175.2],[-41.1,172.9],[-45.1,170.7],[-49,168.6],[-52.4,166.5],[-55.7,164.2],[-59,161.8],[-62.3,159.4],[-65.5,156.8],[-68.8,154.3],[-72,151.7],[-75.3,149.1],[-78.6,146.5],[-81.9,143.8],[-85.2,141.1],[-88.5,138.4],[-91.8,135.7],[-95.2,133],[-98.5,130.3],[-101.9,127.6],[-105.2,124.8],[-108.6,122.1],[-112,119.3],[-115.4,116.6],[-118.8,113.8],[-122.3,111.1],[-125.9,108.5],[-129.5,106.1],[-133.2,103.7],[-136.9,101.1],[-140.4,98.5],[-143.9,95.7],[-147.4,92.9],[-150.8,90.1],[-154.4,87.4],[-158.1,84.9],[-161.5,82.6],[-165,80.4],[-168.4,78.2],[-171.9,76],[-175.3,73.8],[-178.5,71.3],[-181.6,68.6],[-184.7,65.7],[-187,62.1],[-188.1,58],[-187.6,53.8],[-185.8,50],[-182.7,47.2],[-179,45.6],[-175.1,44.5],[-171.1,43.5],[-167.3,42.3],[-163.2,41.1],[-159.1,40],[-155.2,38.7],[-151.3,37.2],[-147.5,35.6],[-143.6,33.8],[-139.9,31.9],[-136.1,29.9],[-132.6,27.9],[-128.9,26],[-125,24.1],[-121,22.2],[-117.3,20.6],[-113.5,18.9],[-109.7,16.9],[-106,14.7],[-102.3,12.5],[-98.4,10.4],[-94.8,8.6],[-91.1,6.9],[-87.4,5.2],[-83.6,3.4],[-79.9,1.7],[-76.2,0.1],[-72.7,-2],[-69.4,-4.5],[-66.6,-7.5],[-63.9,-10.7],[-61.8,-14.1],[-60.5,-18.1],[-60.4,-22.3],[-61.1,-26.3],[-61.9,-30.4],[-62.8,-34.4],[-64.2,-38.5],[-65.6,-42.4],[-67.1,-46.4],[-68.4,-50.6],[-69.5,-54.6],[-70.7,-58.7],[-72.1,-62.8],[-73.5,-66.5],[-74.8,-70.4],[-76.1,-74.4],[-77.3,-78.4],[-78.5,-82.6],[-79.6,-86.8],[-80.8,-91],[-81.9,-94.9],[-83.1,-99.2],[-84,-103.2],[-84.8,-107.2],[-85.2,-111.2],[-85.3,-115.3],[-85.3,-119.8],[-85.2,-124.2],[-84.9,-128.5],[-84.1,-132.7],[-82.8,-136.7],[-80.7,-140.1],[-77.9,-143.5],[-74.9,-146.5],[-71.9,-149.4],[-68.5,-151.9],[-64.9,-153.9],[-60.7,-155.1],[-56.7,-155.8],[-52.4,-156.2],[-48,-156.4],[-43.7,-156.5],[-39.4,-156.7],[-35.1,-156.6],[-30.8,-156.7],[-26.7,-156.8],[-22.6,-156.8],[-18.5,-156.7],[-14.2,-156.6],[-10.2,-156.6],[-6,-156.8],[-1.7,-157.1],[2.3,-157.5],[6.4,-157.9],[10.5,-158.5],[14.5,-159.6],[18.4,-160.8],[22.1,-162.8],[25.1,-165.7],[26.9,-169.4],[27.9,-173.4],[29.2,-177.2],[30.8,-181],[33.1,-184.4],[36.5,-186.6],[40.6,-187.1],[44.5,-185.8],[48.1,-183.7],[51.6,-181.6],[55.3,-179.6],[58.9,-177.8],[62.8,-176.6],[66.8,-175.7],[71,-174.9],[75,-174.4],[79.2,-174.2],[83.2,-174.2],[87.4,-174.3],[91.7,-174.3],[95.8,-173.9],[100,-173.4],[104,-173.2],[108.2,-173.2],[112.5,-173.2],[116.9,-173.1],[121,-172.9],[125.1,-172.6],[129.4,-172.4],[133.7,-172.1],[138.1,-171.9],[142.6,-171.6],[146.6,-171.3],[150.7,-171],[154.9,-170.7],[159.1,-170.5],[163.4,-170.2],[167.8,-169.9],[172.1,-169.6],[176.6,-169.3],[181,-169],[185,-168.7],[189.6,-168.4],[194.1,-168],[198.2,-167.5],[202.2,-166.8],[206.1,-166.1],[210.1,-165.3],[214,-164.5],[218,-163.9],[222,-163.2],[226.4,-162.4],[230.8,-161.3],[235,-159.7],[239.1,-157.9],[243.1,-155.9],[247,-153.8],[250.8,-151.7],[254.7,-149.5],[258.3,-147.3],[261.9,-145.1],[265.5,-142.7],[269.1,-140.4],[272.6,-138.2],[276.1,-135.9],[279.3,-133.3],[281.6,-129.7],[282.5,-125.7],[282.7,-121.4],[283.1,-117.2],[283.7,-113.1],[284.4,-108.8],[285.1,-104.6],[285.8,-100.3],[286.5,-96.3],[287.2,-92.1],[287.6,-87.7],[288,-83.7],[288.3,-79.6],[288.9,-75.4],[289.6,-71.2],[290.5,-67],[291.5,-62.6],[292.4,-58.2],[292.9,-54.2],[293.4,-50.1],[293.8,-45.9],[294.2,-41.7],[294.9,-37.5],[295.8,-33.3],[296.7,-29],[297.4,-24.7],[298,-20.3],[298.4,-15.8],[298.8,-11.3],[299.2,-6.8],[299.7,-2.8],[300.3,1.2],[300.9,5.2],[301.4,9.3],[301.6,13.4],[301.8,17.5],[301.9,21.5],[302,25.7],[302.1,30],[302.2,34.2],[301.9,38.3],[301,42.2],[299.8,46.1],[298.5,49.9],[296.6,53.7],[293.7,56.7],[290.3,59.1],[286.6,61.1],[282.7,62.7],[278.8,63.6],[274.5,64.3],[270.4,64.3],[266.2,63.8],[262.1,62.4],[258.2,60.9],[254.2,59.4],[250.1,58.1],[246.2,56.9],[242.2,55.7],[238.1,54.6],[233.9,53.4],[229.7,52.2],[225.8,51.1],[221.9,50.1],[217.9,49],[213.9,47.9],[209.8,46.7],[205.7,45.6],[201.6,44.5]]

function loadStored() {
  try {
    const v = JSON.parse(localStorage.getItem(LS_KEY) || 'null')
    return Array.isArray(v) && v.length > 8 ? v : null
  } catch {
    return null
  }
}

const GATE_SPACING = 6 // every Nth centreline point becomes a gate
const GATE_RADIUS = 16 // metres — how close the car must pass to "cross" a gate
const MIN_LAP_MS = 5000 // ignore sub-5s "laps" (sitting on the start gate)
const SAMPLE_DIST = 4 // metres between recorded centreline points

export const lapState = {
  centreline: BAKED_CENTRELINE.length > 8 ? BAKED_CENTRELINE : loadStored() || [],
  gates: [],
  curGate: 0,
  startMs: 0,
  armed: false, // true once we've left the start gate, so the next start-gate pass counts
  recording: false,
  recPath: [],
  version: 0, // bumped when the centreline changes, so the minimap can rebuild
  splits: [], // cumulative ms at each crossed gate on the CURRENT lap (index i = after gate i+1)
  bestSplits: loadBestSplits(), // { version, splits } of the best lap, or null
  delta: null, // signed ms vs best lap at the most recent gate (null = unknown/invalid)
}

function buildGates() {
  const c = lapState.centreline
  const g = []
  for (let i = 0; i < c.length; i += GATE_SPACING) g.push(c[i])
  lapState.gates = g
  lapState.version++
}
buildGates()

export function hasCentreline() {
  return lapState.gates.length >= 3
}

// --- recorder ---------------------------------------------------------------
export function toggleRecording() {
  if (lapState.recording) return stopRecording()
  lapState.recording = true
  lapState.recPath = []
  console.log('[REDLINE] centreline recording STARTED — drive one full lap, then press L again to stop.')
}

export function recordSample(x, z) {
  if (!lapState.recording) return
  const p = lapState.recPath
  const last = p[p.length - 1]
  if (!last || Math.hypot(x - last[0], z - last[1]) > SAMPLE_DIST) {
    p.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10])
  }
}

export function stopRecording() {
  lapState.recording = false
  const p = lapState.recPath
  if (p.length < 8) {
    console.warn('[REDLINE] recording too short (<8 points), discarded.')
    return
  }
  lapState.centreline = p
  buildGates()
  lapState.curGate = 0
  lapState.armed = false
  try { localStorage.setItem(LS_KEY, JSON.stringify(p)) } catch {}
  console.log(`[REDLINE] centreline recorded: ${p.length} points → ${lapState.gates.length} gates. Saved to localStorage.`)
  console.log('[REDLINE] To bake it permanently, paste this line into src/game/lapTimer.js:')
  console.log('const BAKED_CENTRELINE = ' + JSON.stringify(p))
}

// --- timing -----------------------------------------------------------------
// signed ms vs the best lap at the same gate, if comparable (same centreline version)
function deltaAt(index, ms) {
  const bs = lapState.bestSplits
  if (!bs || bs.version !== lapState.version) return null
  const ref = bs.splits[index]
  return typeof ref === 'number' ? ms - ref : null
}

export function resetLap(nowMs) {
  lapState.curGate = 0
  lapState.armed = false
  lapState.startMs = nowMs
  lapState.splits = []
  lapState.delta = null
  telemetry.currentLap = 0
}

// Call every frame while driving. Returns the elapsed ms of a JUST-completed lap, else 0.
export function updateLap(x, z, nowMs) {
  if (!hasCentreline()) {
    telemetry.currentLap = 0
    return 0
  }
  telemetry.currentLap = lapState.armed ? nowMs - lapState.startMs : 0
  const gate = lapState.gates[lapState.curGate]
  if (!gate) return 0
  if (Math.hypot(x - gate[0], z - gate[1]) >= GATE_RADIUS) return 0

  // crossed the current gate
  if (lapState.curGate === 0) {
    if (lapState.armed) {
      const elapsed = nowMs - lapState.startMs
      lapState.startMs = nowMs
      lapState.curGate = 1
      if (elapsed > MIN_LAP_MS) {
        // finish line: final delta is vs the best lap's LAST split (= its total)
        const bs = lapState.bestSplits
        if (bs && bs.version === lapState.version && typeof bs.splits[bs.splits.length - 1] === 'number') {
          lapState.delta = elapsed - bs.splits[bs.splits.length - 1]
        }
        return elapsed
      }
      return 0
    }
    lapState.armed = true
    lapState.startMs = nowMs
    lapState.curGate = 1
  } else {
    const i = lapState.curGate - 1 // this many gates crossed incl. the one just passed
    const t = nowMs - lapState.startMs
    lapState.splits[i] = t
    lapState.delta = deltaAt(i, t)
    lapState.curGate = (lapState.curGate + 1) % lapState.gates.length
  }
  return 0
}

// After a completed lap: on a PB, store this lap's splits as the new reference.
// Always clears the in-progress splits so the next lap starts clean. The delta readout
// deliberately lingers until the next gate so the driver gets to see their finish delta.
export function commitLapResult(isPB) {
  if (isPB && lapState.splits.length) {
    lapState.bestSplits = { version: lapState.version, splits: [...lapState.splits] }
    try { localStorage.setItem(BEST_SPLITS_KEY, JSON.stringify(lapState.bestSplits)) } catch {}
  }
  lapState.splits = []
}
