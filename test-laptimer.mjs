// Headless verification of lapTimer gate timing + best-lap split deltas.
// Simulates cars driving the BAKED_CENTRELINE at various speeds and asserts:
//   arming, lap completion, split counts, delta sign/magnitude, PB persistence,
//   centreline-version invalidation, and reset behaviour. Run: node test-laptimer.mjs
import { updateLap, resetLap, commitLapResult, lapState } from './src/game/lapTimer.js'

let failed = 0
function check(name, cond, detail = '') {
  const mark = cond ? 'PASS' : 'FAIL'
  if (!cond) failed++
  console.log(`${mark}  ${name}${detail ? '  (' + detail + ')' : ''}`)
}

const C = lapState.centreline
check('baked centreline present', C.length > 100, `${C.length} pts -> ${lapState.gates.length} gates`)

// Drive one lap: walk every centreline point in order over `lapMs`, then continue past the
// array end (wrapping to its start — the centreline is a LOOP) until the finish gate fires.
// Consecutive baked points are ~4 m apart, so each gate (every 6th point) is crossed in order.
function drive(lapMs, startAt) {
  let result = 0
  const total = Math.floor(C.length * 1.1) // +10% wrap so the final metres reach the finish gate
  for (let k = 0; k < total && result === 0; k++) {
    const i = k % C.length
    const t = startAt + Math.round((k / C.length) * lapMs)
    const e = updateLap(C[i][0], C[i][1], t)
    if (e > 0) result = e
  }
  return result
}

resetLap(0)
let lap1 = drive(74000, 0)
check('first lap completes', Math.abs(lap1 - 74000) < 500, `${lap1} ms`)
check('splits recorded per intermediate gate', lapState.splits.length === lapState.gates.length - 1,
  `${lapState.splits.length} vs ${lapState.gates.length - 1} gates`)
check('splits are cumulative +ve and monotonic', lapState.splits.every((v, i) => v > 0 && (i === 0 || v > lapState.splits[i - 1])))

commitLapResult(true)
check('PB stores best splits on current version',
  lapState.bestSplits && lapState.bestSplits.version === lapState.version && lapState.bestSplits.splits.length === lapState.gates.length - 1)

// Slower second lap: every gate should read a positive (worse) delta
resetLap(100000)
drive(80000, 100000)
const deltasSlow = []
for (let i = 0; i < lapState.splits.length; i++) {
  // recompute what deltaAt saw: splits[i] vs bestSplits.splits[i]
  deltasSlow.push(lapState.splits[i] - lapState.bestSplits.splits[i])
}
check('slow lap shows positive deltas', deltasSlow.every((d) => d > 0), `last +${(deltasSlow.at(-1) / 1000).toFixed(2)}s`)
const slowSplit0 = lapState.splits[0]
commitLapResult(false)
check('non-PB does not overwrite best', lapState.bestSplits.splits[0] !== slowSplit0,
  `best ${lapState.bestSplits.splits[0]} vs slow ${slowSplit0}`)

// Faster third lap: deltas turn negative, PB commits
resetLap(200000)
const finishFast = drive(70000, 200000)
check('fast lap completes', Math.abs(finishFast - 70000) < 500, `${finishFast} ms`)
check('finish delta vs best is negative', lapState.delta != null && lapState.delta < 0,
  `${lapState.delta < 0 ? '' : '+'}${(lapState.delta / 1000).toFixed(2)}s`)
const oldBest0 = lapState.bestSplits.splits[0]
commitLapResult(true)
check('faster PB replaces stored splits', lapState.bestSplits.splits[0] < oldBest0)

// Re-tracing the centreline bumps version -> stale best splits must stop producing deltas
lapState.version++
resetLap(300000)
drive(72000, 300000)
check('version bump invalidates old deltas', lapState.delta == null)
lapState.version--

// Reset clears transient state
resetLap(400000)
check('resetLap clears splits + delta', lapState.splits.length === 0 && lapState.delta == null && !lapState.armed)

console.log(failed === 0 ? '\nALL PASS ✅' : `\n${failed} FAILURES ❌`)
process.exit(failed === 0 ? 0 : 1)
