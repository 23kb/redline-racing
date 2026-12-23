# REDLINE: project handoff

Last updated: 2026-12-23, after the full rebuild. The older notes (sections 1 to 18) are in Git
history: `git show f8268f3:HANDOFF.md`.

## What it is

A browser racing game on the real Laguna Seca. Arcade feel: grippy, weighty, forgiving. Two modes:

- **Race**: start last of six, 1/3/5 laps, three difficulty levels.
- **Time trial**: medals, a live delta, and a ghost of your best lap.

Extra ways to run it: `?spline` is the small procedural circuit, and the **J** key hands the wheel to
the Jev driver (needs `TYPESAFE_API_KEY`; every decision is a paid call). `?pure` drops Jev's limits.

Personal project: GitHub `23kb`.

## What changed in the rebuild, and why

- **The track was half size and driven backwards.** The old scale gave a 1,807 m lap; the real one is
  3,602 m. It is now 3,606 m, runs anticlockwise, and uses the painted grid and start line.
- **New physics** (`vehicle.js`). It replaces Rapier's raycast vehicle controller, whose tyres could
  not hold a slide. The player and the rivals drive the same car.
- **The collider is baked** from the visual mesh (`tools/bake-track.mjs`) and knows which surface each
  triangle is. The old smoothing, welding and lap-recorder code is gone.
- **Old best laps don't count.** Times are stored under new `v2` keys.

## Code map

| File | Job |
|---|---|
| `game/session.js` | The one live session: course, race, rivals, ghost |
| `game/race.js` | Rules: grid, laps, places, cuts, wrong way, finish. Difficulty levels are here |
| `game/ai.js` | Rival driving: racing line, braking, overtaking |
| `game/course.js` | Centreline maths, racing line, target speed for every point |
| `game/courseData.js` | Baked centreline and road edges. Generated, don't edit |
| `game/vehicle.js` | Car physics, plus the keyboard steering ramp and steering help |
| `game/config.js` | Every handling default |
| `game/Cars.jsx` | Connects input, race and physics once per step; collisions; telemetry |
| `game/LagunaTrack.jsx` | Track visuals, asphalt grain, start line, collider |
| `game/ChaseCamera.jsx` | Chase, far, hood, menu and results cameras |
| `scene/Scene.jsx`, `scene/Effects.jsx` | Sun, shadows, tone mapping, bloom |
| `scene/AutoQuality.jsx` | Trades resolution, then effects, for frame rate |
| `state/telemetry.js` | Per-frame values read by HUD and audio, no React |

`course.js`, `race.js`, `ai.js`, `vehicle.js` and `trackCollider.js` import no React or three.js, so
the tests run the exact files the game uses.

## Conventions

- Metres, seconds and radians in the logic; km/h only for display.
- Heading `h`: forward is `(sin h, cos h)`, the driver's right is `(-cos h, sin h)`.
- Car space: +Z forward, +Y up, **+X is the driver's left**. Steering +1 is full left.
- Course `offset` and `line` are + to the driver's right.

## Testing

```
node test-physics.mjs   acceleration, braking, cornering, handbrake, reverse, sand
node test-race.mjs      full races on the real track, plus a clumsy keyboard driver
npm run build
```

In the dev server the console has `__run(seconds)` to step the game at a fixed 60 fps, which works in
a hidden tab, and `__shot({ car: 0 })` to render the scene from any camera. See `src/dev/shot.js`.
Block Supabase and `/api/jev` before you test laps, or you post scores and spend credits.

A hidden browser pane runs slowly, so don't judge frame rate or load time there.

## Baking

Only needed if the source models change. The commands are at the top of `tools/bake-track.mjs` and
`tools/bake-car.mjs`. The full-detail `car.glb` is in Git: `git show f8268f3:public/models/car.glb`.

## Known gaps

- No touch controls, so phones can open the game but not drive.
- The Supabase project is deleted. The board shows the computer drivers and your own best.
- All six cars are the same model in different colours.
- Not yet played on a real gamepad.

## Assets and licensing

The `phy-body-...-trimesh-0kg-collider` / `avatar-here` / `phy-wheel-front-left` / `camera-position`
GLB convention = the **`bandinopla/threejs-cannones-rigger`** Blender→GLB physics-rigger addon (MIT).
Its "test assets" pile is **ripped from real games** (GTA San Andreas, Burnout, de_dust2, F1 tracks,
**and Laguna Seca**), with **no license/attribution**. REDLINE only contains `laguna.glb` + 2 candidate
cars + the legit three.js Ferrari (`car.glb`) — none of the GTA/Burnout junk. BUT `laguna.glb` very
likely came from that same ripped pile → murky provenance.
**RESOLVED 2026-06-26 (user call):** licensing is fine to ship — it's an adaptation of the real Laguna
Seca circuit (not a GTA map), and the asset is in common use by other devs. Public ship is cleared.
Clean alternatives if ever wanted: **Kenney** Racing/Car kits (CC0), or commission real CC0 models.

---

## Supabase

- **Names + leaderboard + Supabase scoring (2026-06-27):**
  - Menu now has a **name input**; DRIVE is disabled until a name is entered. Name persisted to
    `localStorage` (`redline.playerName.v1`) + in `store.playerName`.
  - **Leaderboard** (`src/ui/Leaderboard.jsx`, 🏁 button on menu) — global board, fastest lap per
    driver. Current player's row highlighted. `store.leaderboardOpen` / `toggleLeaderboard`.
  - **Supabase** (`src/state/leaderboard.js`) — was NOT wired before (lib installed, no code; scores
    were localStorage-only). Now: `submitScore(name, ms)` on each PB (from `store.completeLap`),
    `fetchLeaderboard()` merges a `SEED` list (Umair on top @ 1:14.20 + rivals) with the DB rows,
    dedupes by name, sorts fastest-first. **Fails soft** → seed-only board if DB unreachable.
  - **REQUIRED Supabase setup** (run once in SQL editor) — creates `public.scores` + RLS:
    ```sql
    create table if not exists public.scores (
      id bigint generated always as identity primary key,
      name text not null check (char_length(name) between 1 and 24),
      time_ms integer not null check (time_ms > 0 and time_ms < 3600000),
      created_at timestamptz not null default now());
    alter table public.scores enable row level security;
    create policy "anyone can read scores" on public.scores for select using (true);
    create policy "anyone can add a score" on public.scores for insert with check (true);
    create index if not exists scores_time_idx on public.scores (time_ms asc);
    ```
  - To show ONLY real players later, drop `SEED` from the `mergeBest(SEED, data)` call in
    `leaderboard.js`.
- **Security review (2026-06-27):** `.gitignore` correctly ignores `.env`/`.env.*` (keeps
  `.env.example`); no hardcoded secrets in the repo; ElevenLabs key is server-only (not `VITE_`, not
  in client, not needed on Vercel — sounds are pre-baked in `public/audio/`). Only the two
  `VITE_SUPABASE_*` vars ship to the client (by design; anon key, safe with RLS above).
