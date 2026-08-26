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

// Seed entries so the board looks alive out of the box (and before the DB exists). Times in ms.
export const SEED = [
  { name: 'Umair', time_ms: 74200 },
  { name: 'Vettel', time_ms: 76880 },
  { name: 'Senna', time_ms: 78410 },
  { name: 'Maya', time_ms: 80050 },
  { name: 'Kenji', time_ms: 82670 },
  { name: 'Rookie', time_ms: 89240 },
]

// merge two score lists, keep each name's best time, sort fastest-first
function mergeBest(...lists) {
  const best = new Map()
  for (const list of lists) {
    for (const r of list || []) {
      if (!r || !r.name || !(r.time_ms > 0)) continue
      const b = best.get(r.name)
      if (b == null || r.time_ms < b) best.set(r.name, r.time_ms)
    }
  }
  return [...best.entries()]
    .map(([name, time_ms]) => ({ name, time_ms }))
    .sort((a, b) => a.time_ms - b.time_ms)
}

export async function submitScore(name, timeMs) {
  if (!name || !(timeMs > 0)) return
  try {
    const supabase = await getClient()
    if (!supabase) return
    await supabase.from('scores').insert({ name: name.slice(0, 24), time_ms: Math.round(timeMs) })
  } catch {
    /* fail soft — never block gameplay on a network hiccup */
  }
}

// Top N players (best lap each). Always returns at least the seed list.
export async function fetchLeaderboard(limit = 10) {
  const fallback = mergeBest(SEED).slice(0, limit)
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
      .order('time_ms', { ascending: true })
      .limit(300)
    if (error || !data) return fallback
    return mergeBest(SEED, data).slice(0, limit)
  } catch {
    return fallback
  }
}
