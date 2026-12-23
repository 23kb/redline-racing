// Real cross-player leaderboard via Supabase. The publishable/anon key is meant to be public
// (it ships in the client bundle) — safety relies on Row Level Security on the `scores` table
// (see the SQL in HANDOFF.md §17). Everything here fails soft: if Supabase isn't reachable or
// the table isn't set up yet, the UI falls back to SEED so the board is never empty.
//
// supabase-js is dynamic-imported on first use, so it stays out of the main bundle — players
// only download it if they open the leaderboard or set a PB.
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
let clientPromise = null
function getClient() {
  if (!url || !key) return Promise.resolve(null)
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(url, key))
  return clientPromise
}

// Below this nobody has driven a full-size lap; it also drops rows from the old half-size track.
const FASTEST_POSSIBLE = 85000

// The computer drivers' laps, so there is always something to chase. Marked CPU on the board.
export const SEED = [
  { name: 'Vega', time_ms: 99500, cpu: true },
  { name: 'Mori', time_ms: 101200, cpu: true },
  { name: 'Brandt', time_ms: 103400, cpu: true },
  { name: 'Okoro', time_ms: 106100, cpu: true },
  { name: 'Silva', time_ms: 109800, cpu: true },
]

// merge two score lists, keep each name's best time, sort fastest-first
function mergeBest(...lists) {
  const best = new Map()
  for (const list of lists) {
    for (const r of list || []) {
      if (!r || !r.name || !(r.time_ms > 0)) continue
      const b = best.get(r.name)
      if (b == null || r.time_ms < b.time_ms) best.set(r.name, { name: r.name, time_ms: r.time_ms, cpu: !!r.cpu })
    }
  }
  return [...best.values()]
    .sort((a, b) => a.time_ms - b.time_ms)
}

export async function submitScore(name, timeMs) {
  if (!name || !(timeMs > FASTEST_POSSIBLE)) return
  try {
    const supabase = await getClient()
    if (!supabase) return
    await supabase.from('scores').insert({ name: name.slice(0, 24), time_ms: Math.round(timeMs) })
  } catch {
    /* fail soft — never block gameplay on a network hiccup */
  }
}

// Top N players (best lap each). `mine` is this browser's own best, shown even when offline.
export const localBoard = (limit = 10, mine = []) => mergeBest(SEED, mine).slice(0, limit)

export async function fetchLeaderboard(limit = 10, mine = []) {
  const fallback = localBoard(limit, mine)
  let supabase
  try {
    supabase = await getClient()
  } catch {
    return fallback
  }
  if (!supabase) return fallback
  try {
    const { data, error } = await supabase
      .from('scores')
      .select('name,time_ms')
      .gte('time_ms', FASTEST_POSSIBLE)
      .order('time_ms', { ascending: true })
      .limit(300)
    if (error || !data) return fallback
    return mergeBest(SEED, mine, data).slice(0, limit)
  } catch {
    return fallback
  }
}
