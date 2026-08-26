# REDLINE — Project Handoff

A living handoff doc so any new session can understand the game and continue building.
Last updated: 2026-06-26.

---

## 1. What REDLINE is

REDLINE is a **GTA-style browser racing game** — a personal side project by Umair (GitHub personal:
`23kb`; do NOT push to his work account `mumair23`). It started as a time-trial racer on a procedural
track and is being upgraded to a real **Laguna Seca** circuit with realistic everything.

Inspiration is **APEX** (https://apex-racing-v1.vercel.app/), a web sim-racer. REDLINE deliberately
diverges: **arcade GTA feel, NOT Forza/GT sim** — grippy, weighty, forgiving, with deliberate
(handbrake / low-grip) drifts. No sim assists (no TC/ABS/manual).

Currently it is a **drivable free-roam** of the real Laguna Seca GLB. Lap timing + minimap are now
rebuilt on a **driven centreline** (Phase C — DONE; press **L** to record a lap; see §15).

---

## 2. Tech stack

- **Vite** + **React 19** + **@react-three/fiber** (R3F) + **@react-three/drei**
- **@react-three/rapier** `^2.2.0` (physics; uses `@dimforge/rapier3d-compat`)
- **zustand** (discrete state + tuning store), **leva** (dev tuning panel)
- **GSAP**, procedural **Web Audio** (Howler-style, hand-rolled in `audio.js`)
- HDRI dusk environment (Poly Haven), Draco-compressed GLBs

Primary dir: `C:\Users\PC\Desktop\REDLINE`. Not a git repo yet.

---

## 3. How to run & VERIFY (read this before testing anything)

**CRITICAL constraint:** the Claude Preview tab runs **hidden** → `requestAnimationFrame` pauses →
the 3D scene/physics freeze and screenshots time out. **Do NOT rely on preview screenshots.**

Verification workflow:
- **Physics:** `cd C:\Users\PC\Desktop\REDLINE && node test-physics.mjs` — a headless Rapier sim.
  It now **imports the real `src/game/config.js`** (it used to hard-code a stale copy — fixed), so it
  always mirrors the game. Checks accel / brake-planted / cornering-no-spin / handbrake-drift / coast.
- **Compiles:** `npm run build`.
- **Feel / looks:** the **USER** runs `npm run dev` in a visible browser and reports back. You tune;
  they confirm; then you bake their preferred values as defaults. **You cannot see the screen** — use
  Leva controls + on-screen readouts + console dumps to let the user feed back coordinates/values.

Gotchas:
- cwd resets to Desktop between Bash calls → always `cd C:\Users\PC\Desktop\REDLINE &&` first.
- Don't use `npm --prefix` (a shell hook drops the flag). Use `cd REDLINE && npm ...`.
- GLB inspection helpers (no Draco decode needed; glTF requires POSITION min/max):
  `node inspect-glb.mjs "<path>"` (quick), `node detail-glb.mjs "<path>"` (world AABBs / spawn / collider).

---

## 4. Key files

```
src/game/
  config.js           # ALL handling knobs (TUNING) + car geometry (CAR) + FREE_ROAM flag
  Car.jsx             # the vehicle: input→forces, grip/drift, surface grip, rough-spot logger, telemetry
  useVehicleController.js  # wraps Rapier DynamicRayCastVehicleController (wheels/suspension)
  CarModel.jsx        # loads public/models/car.glb (three.js Ferrari), spins/steers wheel_fl/fr/rl/rr
  LagunaTrack.jsx     # loads laguna.glb: visual + baked trimesh collider + Leva fit + material finder
  colliderSmooth.js   # ground-only/Y-only collider height smoothing (kills twitch w/o floating); unit-tested
  lagunaFit.js        # shared mutable spawn pose the car reads on reset
  surface.js          # shared mutable {tarmacMeshes, onTarmac} for dirt-vs-road grip
  Billboards.jsx      # custom 23kb / "AI Friday" canvas-text trackside signs (Leva-positioned)
  Sparks.jsx          # additive GPU spark burst on collisions (emit(x,y,z,count)); mounted in Scene
  trackPath.js        # OLD procedural spline (lap/minimap/offtrack/barriers) — inert in free-roam
  Track.jsx, Scenery.jsx   # OLD procedural track + low-poly scenery — not rendered in free-roam
  audio.js            # ALL sampled now: engine = ElevenLabs loops (idle/low/high crossfade+pitch by rpm) + shift one-shot; tyre = skid.wav/tire.mp3. Procedural only for impact noise + UI blips.
  lapTimer.js         # Phase C: driven-centreline recorder (L key) + gate-based lap timing + localStorage persist
  ChaseCamera.js, Smoke.jsx, input.js
src/scene/
  Scene.jsx           # assembles lights/env/Physics; swaps Track→LagunaTrack + Billboards in FREE_ROAM
  Effects.jsx
src/ui/
  HUD.jsx             # lap time + live X/Z/Y readout + J-key rough dump + L-key lap record; speedo moved to Speedo.jsx
  Speedo.jsx          # APEX-style SVG gauge: speed needle + RPM fill arc + digital km/h + gear (driven by telemetry)
  Minimap.jsx         # draws the traced Laguna centreline (rebuilds on record); "PRESS L TO MAP" until one exists
  Menu, Countdown, Setup.jsx, SetupButton.jsx, MuteButton, GameAudio
src/state/
  store.js            # zustand: phase (menu/countdown/racing), laps, best, resetNonce, mute, setup
  tuning.js           # zustand SETUP-panel store, seeded from config.TUNING (car reads getState())
  telemetry.js        # per-frame mutable values (no React re-render); now includes y
test-physics.mjs      # headless physics verification (imports real config)
test-smooth.mjs       # headless unit test for colliderSmooth (ground flattens, walls/XZ frozen)
gen-engine-sfx.mjs    # ElevenLabs engine-SFX generator (edit prompts + run to regenerate engine audio)
inspect-glb.mjs, detail-glb.mjs   # GLB inspectors
public/models/        # car.glb (Ferrari), laguna.glb (the track)
public/audio/         # tyre: skid.wav, tire.mp3 | engine (ElevenLabs): engine-idle/low/high.mp3, engine-shift.mp3
public/hdri/sky.hdr
```

---

## 5. Laguna Seca integration (Phase A — DONE)

GLB at `public/models/laguna.glb` (copied from `C:\Users\PC\Downloads\laguna seca track.glb`, 8.5 MB,
Draco + WebP). It ships its OWN physics data, which made this tractable:

- **Visual** = node `mesh` → mesh `Mesh_0` (87.5k tris, 21 materials; node has baked scale `[100,100,100]`).
- **Collider** = node `phy-body-main-trimesh-0kg-collider` → mesh `Plane` (**22.1k tris**), a separate
  lighter collision mesh. We build the Rapier trimesh from THIS (not the visual), and hide it visually.
- **Spawn** = empty node `avatar-here` at raw `(380, 37.8, 86)`.

`LagunaTrack.jsx` flow: clone scene → render visual under a Leva-transformed `<group>` → hide collider
node → bake collider geometry into world space (apply the live transform matrix M to verts) → feed a
fixed `<TrimeshCollider args={[verts, indices, FIX_INTERNAL_EDGES]}>` → resolve car spawn = `avatar-here`
× M → write to `lagunaFit`. Up-axis turned out to be Y (no rotation needed).

**Baked fit defaults (Leva "Laguna Seca" folder), user-confirmed:**
`scale 0.41`, `posX/Y/Z 0/0/0`, `rotX/Y/Z 0/0/0`, `spawnYawDeg -122`, `spawnLift 2.3`.

**Important trimesh fix:** wheels/chassis were catching on internal triangle edges ("jerk-jerk-lose
control"). Fixed with Rapier `TriMeshFlags.FIX_INTERNAL_EDGES` (= **144**, includes
MERGE_DUPLICATE_VERTICES) passed as the 3rd arg to `TrimeshCollider`. (`@react-three/rapier` forwards
the 3rd `args` element into `ColliderDesc.trimesh` — verified in its dist.)

Free-roam gating: `config.FREE_ROAM = true`. In `Scene.jsx`, FREE_ROAM renders `<LagunaTrack/>` +
`<Billboards/>` instead of `<Track/>` + `<Scenery/>`, and hides the procedural grass plane (safety
collider sunk to y=-40). In `Car.jsx`, FREE_ROAM disables spline off-track/barrier/lap-timing, spawns at
`lagunaSpawn`, keeps flip-respawn, and adds a fall-respawn (`pos.y < -15 → doReset`).

---

## 6. Handling model (GTA arcade)

Physics = Rapier **DynamicRayCastVehicleController** (raycast suspension + per-wheel tyre friction).
Low CoM via `setAdditionalMassProperties` (the key anti-flip trick). GTA "traction curve": rear grip
falls as it slides (`slipFalloff`) → catchable drift; a yaw-damping `driftAssist` holds the slide
instead of spinning. Drift is deliberate (handbrake / low grip), not default-on.

**Current `config.js` values (after 2 tuning passes on the real track):**

| Knob | Value | Notes |
|---|---|---|
| engineForce | 27 | scaled with mass 4.5 |
| reverseForce | 13 | |
| brakeForce | 0.3 | ≈1.8g. brake LOCKS wheels; decel≈56×force m/s². usable range ~0.1–0.4 |
| topSpeed | 180 km/h | was 230 (too fast/toy) |
| throttleRate | 4.0 | weightier delivery |
| engineBrake | 0.02 | light coast-down |
| maxSteer | 0.30 | was 0.38 (too twitchy) |
| highSpeedSteer | 0.09 | |
| steerLerp | 3.5 | gentler turn-in |
| gripFront / gripRear | 3.2 / 3.0 | tarmac |
| dirtGripMul | 0.4 | grip ×factor off-tarmac (skid) |
| slipFalloff | 0.15 | |
| driftGrip | 1.4 | rear grip while handbraking |
| powerSlide | 0.25 | |
| driftAssist | 0.6 | anti-spin yaw damp |
| wallStart/wallPush/wallBounce | 0.8 / 16 / 0.5 | spline barriers (inert in free-roam) |
| suspensionStiffness | 62 | scales ~linear with mass |
| suspensionRest | 0.26 | ride height (clearance for bumps) |
| suspensionTravel | 0.27 | |
| suspensionDamp | 7.5 | anti-dive + anti-jitter |
| linearDamp / angularDamp | 0.06 / 1.6 | |
| CAR.mass | 4.5 | was 3 (more inertia, less toy) |
| CAR.comOffsetY | -0.7 | was -0.5 (kills nose-over) |

**Braking gotcha (2026-06-26):** the Rapier brake is FAR stronger than its number suggests — it locks
the wheels and tyre grip does the rest, so decel ≈ **56 × brakeForce m/s²** (brakeForce 5 = ~28g!,
2.5 = 14g, an instant stop). Realistic hard braking (~0.8–1g) needs brakeForce ≈ **0.15**. Verified with
a one-off `brake-sweep.mjs` (since deleted). If you ever re-raise it, stay well under ~0.5.

**SETUP-panel slider bug (fixed 2026-06-26):** the in-game Brake-force slider was `min 1, max 24` — its
LOWEST setting (1) is already ~3.5g, so the usable 0.1–0.4 range was unreachable and any drag jumped
braking to "instant stop". That's why brake feedback kept flip-flopping. Slider is now `0.05–0.6, step
0.01` (`Setup.jsx`). Default brakeForce `0.3`. Tune it live in the panel now.

Sim-verified: 0–100 ≈ **5.4s**, brake planted, cornering no-spin, drift smooth, coast rolls.
Most knobs are live-tunable in the in-game **SETUP panel** (⚙ top-right / "P" key / menu) which reads
`useTuning.getState()`. `dirtGripMul` is in the tuning store but not yet surfaced as a panel slider.

**User feedback log:** pass 1 (mass/speed/suspension + edge-fix) → jerk reduced to "certain areas
only", but braking still nosed over + steering too twitchy. Pass 2 (steering ease + brake/CoM/anti-dive
+ dirt skid) → **"car physics is better now"**, confirmed good. Remaining = localized twitch (see §9).

---

## 7. Surface grip (dirt skid) — DONE

`surface.js` holds `{tarmacMeshes, onTarmac}`. The user identified the **tarmac = Leva `isolateMat`
index 19** (`TARMAC_MAT_INDEX`). LagunaTrack publishes those meshes; `Car.jsx` raycasts straight down
(`THREE.Raycaster`, throttled ~12 Hz in the visual `useFrame`) against ONLY the tarmac meshes — hit =
on road (full grip), miss = dirt/grass → `offTrack = !onTarmac` → `grip *= dirtGripMul (0.4)` +
`engine *= 0.6`. The HUD readout shows "• DIRT" when off-tarmac (also confirms the raycast works).
If frame hitches appear, add three-mesh-bvh to the tarmac meshes to make the raycast effectively free.

---

## 8. Billboards — partially done

GLB's own billboards (5R TUNING / SP GO / RAD) are baked into a shared, generically-named texture atlas
(`Material__2938` etc.) — can't retext them blind. So `Billboards.jsx` adds custom canvas-text signs,
Leva-positioned (folder "Billboards"). **Baked defaults:** 23kb = `x -60, y 20, z 70, rotY 105, scale
12`; "AI FRIDAY" = `x 54.5, y 20, z 21, rotY 80, scale 10`.

**PENDING:** user wants the existing **"5R Tuning" billboard removed**. Tool exists: Leva "Laguna Seca →
debug → `isolateMat`" (scrub 0–20 to show one material at a time) + `hideMats` (comma list of indices to
hide). User needs to find the 5R index and report it → bake it into `hideMats` default, then place a
23kb sign over it.

---

## 9. Rough-spot tooling + DATA (active task)

Localized twitchiness remains on certain map parts (the bundled 22k-tri collider has noisy triangles).
Tooling to locate it (since we can't see):
- **Live HUD readout** (top-left, free-roam): `X / Z / Y` + "• DIRT".
- **Auto logger** in `Car.jsx`: a sudden pitch/roll angular spike (`hypot(avx, avz)`, excludes yaw =
  steering) while grounded & >15 km/h = a bad triangle → clustered into a 6-unit grid in the `rough`
  ref. **Press `J`** in-game → `window.__redlineRough()` console.tables the 15 worst spots
  (`x, z, hits, jerk`). `window.__redlineRoughClear()` resets.

**REPORTED DATA (2026-06-26, user's first run):**
- A spot the user read off the HUD: `X ≈ 121`, second value `≈ 177` (user labeled it "Y" but the HUD
  order is X/Z/Y — likely Z≈177; treat as approximate).
- `J` console table:

| x | z | hits | jerk |
|---|---|---|---|
| -66 | -30 | 2 | 7.0 |
| -66 | -36 | 1 | 2.8 |
| -78 | -138 | 1 | 2.6 |
| -60 | -162 | 1 | 7.7 |
| 282 | -132 | 1 | 3.2 |
| 246 | 54 | 1 | 5.4 |

Second full-map `J` dump (2026-06-26) confirmed spots stay **scattered** (x −78→+282, z −168→+54, hits
1–2, jerk 2.6–7.7) → **global fix**.

**v1 (REVERTED):** a naive full-XYZ Laplacian smooth **backfired** — the collider `Plane` welds road +
walls + terrain into one mesh, so averaging pulled the DRIVING SURFACE toward the walls → car floated +
road→dirt edges warped. Defaulted off.

**v2 (CURRENT, 2026-06-26): ground-only, vertical-only smoothing** in `src/game/colliderSmooth.js`
(`smoothColliderGeometry`, extracted from `LagunaTrack.jsx` for testability). It classifies each triangle
by its normal (|n.y| ≥ `GROUND_DOT` 0.6 = drivable ground/banking; steeper = wall/kerb), then smooths
ONLY the **height (Y)** of vertices that belong purely to ground faces. Verts touching any steep face
(road↔wall edges, kerb lips) are **frozen**, and **X/Z are never moved** — so it structurally cannot
float or shift the track sideways (the v1 failure mode). Re-enabled by default: Leva `smoothIters` 3,
`smoothLambda` 0.5 (Laguna Seca → debug). Unit-tested headless: `node test-smooth.mjs` (asserts ground
flattens ~95%, walls frozen, X/Z unchanged, no NaN). **AWAITING USER:** drive the previously-jerky areas
+ press `J`; scrub `smoothIters` up (max 6) if spots persist, then bake the value as the Leva default.

---

## 10. Pending work / roadmap (prioritized)

1. **Collider smoothing for the twitch** (§9) — DONE v2: ground-only/Y-only smoothing in
   `colliderSmooth.js` (can't float — X/Z frozen, walls frozen), default on (iters 3), unit-tested.
   Awaiting user `J` re-test on the jerky areas.
2. **Barriers not colliding (NEW, reported 2026-06-26):** user noticed the car drives through / doesn't
   bounce off some barriers. In free-roam the OLD spline barrier cushion is disabled, so collisions rely
   entirely on the GLB trimesh — which probably covers the drivable surface + some runoff but NOT all the
   barrier walls. Investigate: does the `Plane` collider include barrier geometry? Options: (a) add wall
   colliders traced along the track edge, (b) re-introduce a soft boundary keyed to the tarmac raycast,
   (c) build barrier colliders from specific visual materials. Needs a decision.
3. **Remove "5R Tuning" billboard** (§8) — DEFERRED (parked by user 2026-06-26).
4. **Phase C — lap timing + real minimap.** DONE (2026-06-26). Implemented the **gate pattern** in
   `lapTimer.js`, fed by a **driven centreline** (couldn't sample the collider blind, so the user traces
   the line). Press **L** to start recording, drive a lap, **L** to stop → path saved to localStorage +
   console-dumped to bake into `BAKED_CENTRELINE`. Gates dropped every 6th point (16 m cross radius);
   ordered `curGate` advance; start/finish gate completes the lap → `completeLap()`. `Minimap.jsx` now
   draws that centreline (rebuilds on record via `lapState.version`), shows a REC dot + "PRESS L TO MAP"
   until a line exists. **AWAITING USER:** record one clean lap, confirm timing/minimap, then either keep
   the localStorage copy or paste the dump into `lapTimer.js` to bake it. Tunables: `GATE_SPACING`,
   `GATE_RADIUS`, `MIN_LAP_MS` in `lapTimer.js`. **BAKED 2026-06-26:** a user-recorded full lap (417
   pts → 70 gates) is now in `BAKED_CENTRELINE`, so the minimap/timing are correct on every load
   (re-recording with L still overrides at runtime).
5. **Speedometer gauge** — DONE (2026-06-26). `Speedo.jsx`: 270° SVG gauge, red speed needle, RPM fill
   arc (cyan→amber→red), digital km/h + gear, all driven imperatively off `telemetry`. Replaced the old
   digital speedo/gear/RPM-bar trio in `HUD.jsx`. Gauge max = `topSpeed × 1.15` rounded to 20.
6. **Tyre screech audio** — DONE (2026-06-26). Uses **real sampled tyres** (user-supplied ElevenLabs
   clips) at `public/audio/`: `skid.wav` = tarmac squeal (drift/brake/handbrake), `tire.mp3` = off-tarmac
   gravel. `audio.js` decodes both async, loops them as always-running sources ducked to 0, and drives
   their gains from `telemetry.drift` / service braking / handbrake (skid playbackRate rises with slip).
   (Replaced the earlier procedural bandpass+LFO squeal.) Added `telemetry.handbrake` and fixed
   `telemetry.brake` to exclude engine-brake coast (Car.jsx).
6b. **Engine audio** — DONE (2026-06-26). The procedural oscillator engine sounded bad → replaced with
   **ElevenLabs-generated Ferrari samples**. Generated via the Sound Effects API (`/v1/sound-generation`,
   `eleven_text_to_sound_v2`, `loop:true` for seamless loops) using the key in `.env`
   (`ELEVENLABS_API_KEY`, NOT VITE_-prefixed = server-only, safe). 3 loops (`engine-idle/low/high.mp3`,
   5s each) + 1 shift one-shot (`engine-shift.mp3`). `audio.js` `loadEngine()` runs all 3 loops
   continuously and `update()` crossfades them by `telemetry.rpm` + pitch-shifts by rpm (the per-gear rpm
   sawtooth = realistic rev-and-shift), and blips the shift on `telemetry.gear` increase. **Tuning knobs
   in `audio.js update()`:** `vol` (loudness 0.55+thr*0.25), `rate` (pitch range 0.88..1.30×). The
   generator script `gen-engine-sfx.mjs` is KEPT in the repo root (active sound iteration) — edit the
   prompts + run `node gen-engine-sfx.mjs` to regenerate.
   **User feedback rounds:** round 1 → idle GOOD (kept), rev + shift "not good". Round 2 (2026-06-26) →
   regenerated low/high with steadier "onboard constant-RPM" prompts (prompt_influence 0.5, away from
   "screaming/raspy") + shorter cleaner shift, and tamed the pitch range to 0.88..1.30×. **AWAITING USER**
   re-judge of rev/shift.
7. **Realistic trees/scenery** — DEFERRED (judgment call 2026-06-26). The Laguna GLB already ships its
   own trees/tents/grandstands, and placing extra instanced scenery blind (no visual feedback) risks
   cluttering the real track. Revisit only if the user wants denser scenery, with assets + live placement.
8. **Car swap to furnariscafatigt** — DEFERRED (parked by user 2026-06-26). The clean candidate:
   meter-scaled (5.6 m), 29.7k tris, 0.94 MB. Wheel nodes are
   `phy-wheel-front/rear-left/right-furnariscafatigt` (NOT the Ferrari's `wheel_fl/fr/rl/rr`), so
   `CarModel.jsx` needs a wheel-node remap. Other candidate `normadic.glb` is neon but ~1000× oversized.
   Both at `C:\Users\PC\Downloads\`.
9. **Hosting on Vercel** — GREEN (user cleared licensing 2026-06-26: it's a Laguna Seca adaptation, not a
   GTA map, and other devs use the same asset). Vite → Vercel is zero-config (preset Vite, build
   `npm run build`, output `dist`; push to personal GitHub `23kb`). Remaining gate: ensure secrets aren't
   client-exposed — only `VITE_`-prefixed env vars reach the browser; the **ElevenLabs key must NOT be
   `VITE_`/called client-side** or it leaks. Deploy-ready anytime.

---

## 11. Asset provenance / licensing (important)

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

## 12. Repo assessment summary (4 repos evaluated)

All 4 = **SKIP the code** (cannon/Ammo RaycastVehicle or no-physics; none port to R3F+Rapier).
- **VeinSyct/ThreeJsCannon** — plain JS, three+cannon-es, unlicensed. Value = identified the asset
  source (rigger above). Test-assets are ripped/unlicensed.
- **WesUnwin/three-game-engine** — competing engine, own render loop, no R3F/vehicle. SKIP.
- **MankyDanky/web-racing** — three+Ammo, MIT. **BORROW its gate/lap pattern** for Phase C. Assets =
  Kenney CC0 (low-poly).
- **FilipiRafael/racer-web** — toy kinematics, no physics/track/laps. SKIP.

Conclusion: stay on R3F+Rapier (already ahead of all 4). Don't swap the physics base — almost all online
racers use cannon/Ammo (incompatible). Good arcade references are ARTICLES (Vazgriz "arcade car
physics", Marco Monster "Racer") = the slip-curve model already implemented.

---

## 13. Leva controls reference (dev panel, top-right)

- **World** → `debugPhysics` (Rapier collider wireframes).
- **Laguna Seca**
  - transform: `scale, posX/Y/Z, rotX/Y/Z` (track fit — already baked).
  - spawn: `spawnYawDeg, spawnLift`.
  - debug: `showVisual, showCollider` (green collider wireframe), `isolateMat` (-1=all, 0–20 show one
    material), `hideMats` (comma indices to hide for good — for the 5R billboard), `smoothIters` /
    `smoothLambda` (collider Laplacian smoothing — §9).
- **Billboards** → 23kb + AI Friday folders: `show, x, y, z, rotY, scale`.
- **Car model** → `rotationY` (π faces forward), `yTrim`, `bodyColor`.

In-game **SETUP panel** (separate from Leva) holds the live handling sliders (Power&Brakes / Grip&Drift
/ Steering / Barriers) + Reset.

---

## 14. Memory

Full chronological history is in the user's memory file
`project-apex-style-racing-game` (under `.claude/projects/C--Users-PC-Desktop/memory/`). This HANDOFF.md
is the in-repo, self-contained version. Keep both updated as work proceeds.

---

## 15. Lap timing — how to map the track (Phase C, `lapTimer.js`)

There's no centreline baked yet, so timing/minimap activate once the user traces the racing line:

1. Start the game (get into **racing**), drive to the start/finish line.
2. Press **L** → console logs "recording STARTED". The minimap shows a red **REC** dot.
3. Drive one clean, full lap roughly on the racing line (stay near the centre — gates use a 16 m
   cross radius).
4. Press **L** again → the path is saved to `localStorage` (survives reloads) and console-dumps a
   `const BAKED_CENTRELINE = [...]` line.
5. The minimap immediately draws the traced shape; the lap clock starts counting on the next
   start-gate pass and `completeLap()` fires each lap (LAST/BEST update, toast + SFX).
6. To bake it permanently (so every browser/visitor gets it), paste the dumped line over
   `BAKED_CENTRELINE` at the top of `src/game/lapTimer.js`.

If a lap doesn't register: you probably drove too wide of a gate. Raise `GATE_RADIUS` (or lower
`GATE_SPACING` for denser gates) in `lapTimer.js`. `MIN_LAP_MS` (5 s) guards against start-line
double-counts.

---

## 16. Pre-deploy round (2026-06-26)

User verdict before this round: braking/smoothing "perfect now", idle + screech good. This round:

- **Handbrake** — two-part fix: (1) decoupled the rear lock from the (now tiny) service brakeForce →
  fixed **rear lock of `2`**; (2) the real culprit — **drift-assist was damping the yaw during the
  handbrake**, so the tail never swung and it felt dead. Now drift-assist runs at **0.5×** while the
  handbrake is held (`Car.jsx` + mirrored in `test-physics.mjs`): the tail steps out (sim slip ~0.67)
  without spinning. Slide amount still tuned by `driftGrip` (SETUP "Handbrake slide").
- **Tyre audio reworked** (`audio.js`): screech (`skid.wav`) now fires **only when sliding sideways**
  (`drift*1.4 − 0.2` deadzone) **or handbraking** — being on dirt no longer screeches. New **dirt-roll
  loop** (`public/audio/dirt.mp3`, ElevenLabs) plays whenever driving off-tarmac, scaled by speed,
  independent of sliding. (`tire.mp3` is now unused but left in place.)
- **Engine** — `engine-low.mp3` sounded like an F2 screamer → regenerated `engine-low` + `engine-high`
  with "modern Ferrari V8 twin-turbo road car, deep/throaty, not racing" prompts (`gen-engine-sfx.mjs`).
  `engine-idle` + `engine-shift` kept.
- **Collisions** — chassis `CuboidCollider` restitution `0 → 0.4` so the car **bounces off** walls
  (safe: wheels are raycast, so the cuboid only contacts walls/hard hits, never rests on the road).
  `onCollisionEnter` now emits a small **spark burst** (`Sparks.jsx`, additive orange GPU points) at the
  car when `speed > 22`, alongside the existing impact shake + sound.
- **Floating fix** — the collision surface sits ABOVE the visual road (separate GLB meshes), so the
  car drove on an invisible plane in the air. Added Leva `colliderYOffset` (Laguna Seca → spawn,
  default −0.2, range ±20) that shifts the road+barrier collider Y down onto the visual road. USER to
  scrub it onto the road and report the value to bake.
- **Barriers made solid** — the collision mesh only had the road + tyre stacks; the side barriers were
  visual-only (car drove through). Now the barrier visual material (isolateMat **20**; 17 = tyres,
  already solid) is turned into trimesh colliders (`BARRIER_MAT_INDICES`, `barrierTrimeshes` in
  `LagunaTrack.jsx`) with restitution 0.4 → car bounces off the real walls. To add/adjust which
  materials are solid, edit `BARRIER_MAT_INDICES`.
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
- **Status: #9 Vercel deploy is next.** All build green. On Vercel set ONLY `VITE_SUPABASE_URL` +
  `VITE_SUPABASE_PUBLISHABLE_KEY` env vars. Do NOT add the ElevenLabs key.

---

## 17. Audit round (2026-08-26) — bugs fixed, sound upgraded, bundle dieted

**Bugs fixed:**
- **Tyre smoke underground** — `Car.jsx` useFrame emitted smoke at hardcoded world `y = 0.12`
  (correct on the old flat track, buried ~15 m below Laguna's elevated road). Now emits at
  `pos.y - 0.62` (car height minus ride height).
- **Hotkeys fired while typing the name** — M/L/J/Esc/P are window-level listeners; typing "Max"
  muted the game, "l" started centreline recording. All handlers (HUD, MuteButton, SetupButton)
  now bail when `document.activeElement` is INPUT/TEXTAREA (Menu already did).

**Sound (`audio.js`):**
- Master **DynamicsCompressor** (threshold −14, ratio 4) between master gain and destination.
- **Wind/road roar**: looping noise buffer → lowpass; gain ∝ speed² (max 0.42 at 180 km/h),
  filter opens with speed. Built in `init()`, driven in `update()`.
- **Downshift blips**: `playShift(vol, rate)` now takes args; gear-down plays quieter/lower
  (0.3 vol, 0.85 rate) with a 120 ms cooldown against threshold flutter.
- Stale "fully procedural" header comment corrected.

**Assets:** `skid.wav` (546 KB) → `skid.mp3` (60 KB, `-q:a 2`); unused `tire.mp3` deleted;
`loadTyre()` loads `/audio/skid.mp3`.

**New features:**
- **Loading screen** (`src/ui/LoadingScreen.jsx`, drei `useProgress`) — progress bar over the
  ~11 MB first load instead of a black void; 30 s escape hatch; mounted in `App.jsx`.
- **Live delta vs best lap** — `lapTimer.js` records cumulative per-gate splits each lap;
  best-lap splits persisted (`redline.bestSplits.v1`) tagged with the centreline `version`
  (re-tracing invalidates them automatically). HUD shows signed seconds at every gate.
  Flow: `updateLap()` → `completeLap(elapsed)` returns isPB → `commitLapResult(isPB)` stores
  splits + clears current. Finish-line delta compares vs best's LAST split (= its total).

**Perf:**
- **leva stubbed out of production**: `vite.config.js` aliases `leva` → `src/dev/leva-stub.js`
  when `mode === 'production'`. Stub returns each control's declared default, folders flattened
  like real leva; `<Leva/>` renders null. Dev panels untouched in `npm run dev`. Verified by
  `test-leva-stub.mjs` + grep (no leva/radix markers in shipped chunk).
- **gsap removed** — menu entrance is CSS `menu-rise` keyframes staggered via per-element
  `--i` custom property (Menu.jsx sets them inline).
- **supabase-js dynamic-imported** on first leaderboard-open/PB-submit (`leaderboard.js`
  `getClient()`); ships as its own lazy chunk (~201 KB), never loaded if untouched.
- Main bundle: **4147 KB → 3677 KB min (1424 → 1279 KB gzip)** + lazy supabase chunk.

**Tests:** added `test-laptimer.mjs` (12 assertions: gates/splits/deltas/PB/version-invalidations)
and `test-leva-stub.mjs`. NOTE: `lapTimer.js` imports telemetry with an explicit `.js` extension
so node can run it — keep that.

**Left as-is (known):** Supabase project deleted (board falls back to SEED; user accepted for
now). When reviving: the `scores` table accepts any `time_ms > 0` — add a server-side floor
(e.g. CHECK `time_ms >= 30000`) or validate in an Edge Function, or the board is spoofable.

---

## 18. Physics-bug round (2026-08-26) — under-map falls + pass-through barriers

**User reports:** car goes under the map somewhere; sometimes barriers don't collide.

**Data:** GLB audit shows the VISUAL mesh (X −1011→+1207) is far wider than the COLLIDER mesh
(X −558→+776) — big strips of visible terrain have NO collision (drive there → fall). Material
names are all generic (`Material__NNNN`), so extra wall materials can only be found visually via
Leva `isolateMat`.

**Changes:**
- **Barriers welded into ONE trimesh body** (`LagunaTrack.jsx`): road collider + material-20
  barrier meshes are now baked into a single `Float32Array`/index buffer → one RigidBody. Two
  touching trimesh bodies had a seam the chassis could clip through at speed. Body restitution
  set 0.4 to keep the old barrier bounce (chassis cuboid is what hits walls; wheels are raycast).
  Old per-barrier RigidBodies + red debug overlay removed.
- **Fall logger** (`Car.jsx`): fall-respawn events cluster into a 6-unit grid;
  console.logs each fall live; **press F** → `window.__redlineFalls()` tables worst spots
  (x/z/falls/deepestY), `__redlineFallsClear()` resets. NEXT STEP: user reproduces a fall, dumps,
  and we patch that spot (or confirm it's the visual-only terrain ring).
- **Engine sound rework v3** (`audio.js`, code-side only — same samples): equal-power crossfade
  (sqrt weights), high loop ×1.22 hot / idle ×0.85 tame, nonlinear pitch curve
  (`rate = 0.78 + rpm^1.25 * 0.62` → ~1.4x at redline), throttle-driven lowpass "load" filter on
  a new engine bus (700 + thr×3600 + rpm×1600 Hz), flat-shift exhaust cut on upshifts
  (bus dips 0.45 → recovers 140 ms), vol now 0.5 + thr×0.3.
  If samples themselves need replacing, `gen-engine-sfx.mjs` regenerates via ElevenLabs
  (costs credits — ask first).

**Open:** visual-only terrain ring (collider AABB gap) unpatched pending fall data; possible
additional barrier materials pending user isolateMat scrub.

**CRASH FIX (same day):** the first weld crashed Rapier wasm (`RuntimeError: unreachable` in
`TA.trimesh`) — the index buffer was allocated with VERTEX-count slots, but a triangle list
needs 3×triangle-count indices (usually MORE than the vertex count) and typed-array overflow
fails silently → corrupted indices. Weld logic extracted to `weldColliderGeometry()` in
`colliderSmooth.js` (sizes from index counts, rejects NaN geometry instead of feeding the wasm)
+ `test-weld.mjs` covers sizes/bounds/offsets/NaN. LagunaTrack now calls it.
