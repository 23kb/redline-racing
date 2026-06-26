# 🏁 REDLINE

A browser **time-trial racing game** — drive a car around a procedurally-built circuit, set lap times, chase your best. Built with React + three.js (R3F) + Rapier physics. No downloaded assets: the car, track, and engine sound are all generated in code.

Inspired by [APEX](https://apex-racing-v1.vercel.app/) by [@mustache_dev](https://x.com/mustache_dev). Vibe-coded.

---

## Run it

```bash
npm install
npm run dev
```

Open the printed `localhost` URL. Click **DRIVE** (or press **Enter**) to start.

## Controls

| Key | Action |
|-----|--------|
| `W` / `↑` | Throttle |
| `S` / `↓` | Brake / reverse |
| `A` `D` / `← →` | Steer |
| `Space` | Handbrake (drift) |
| `R` | Reset to start line |
| `Esc` | Back to menu |
| `M` | Mute |

## Tuning the feel (this is the fun part)

The car's handling is **hand-rolled arcade physics** on top of Rapier's raycast vehicle — and every knob is live-tunable. Open the **Leva panel** (top-right, click to expand) → **"Car feel"**:

- `engineForce` / `topSpeed` — punch and how fast it tops out
- `grip` vs `driftGrip` — lower `driftGrip` = slidier handbrake drifts
- `maxSteer` / `highSpeedSteer` — turn-in vs high-speed stability
- `brakeForce`, `steerLerp`, `reverseForce`

Drive for a minute, nudge a slider, repeat. That loop *is* the game. Defaults are sane but they're mine — make them yours.

> **"World" → `debugPhysics`** toggles collider wireframes if you want to see the raycast vehicle working.

## How it's built

```
src/
  state/        zustand store (phase, laps, best) + per-frame telemetry
  game/
    config.js          all handling defaults + car geometry
    trackPath.js       the circuit spline + nearest-point/lap helpers
    Track.jsx          procedural road, curbs, start line
    Car.jsx            the vehicle: drive/brake/steer/drift, lap timing, respawn
    useVehicleController.js   Rapier raycast-vehicle wiring
    ChaseCamera.jsx    smooth chase cam (lag, speed-FOV, shake)
    CarModel.jsx       the low-poly car mesh
    Smoke.jsx          GPU tyre-smoke particles
    audio.js           procedural engine + SFX (Web Audio)
  scene/          Scene (lights, sky, physics) + postprocessing
  ui/             HUD, menu, countdown, audio driver
```

Physics feel is intentionally **not** a generic rigid body — it's a tuned raycast vehicle, because that's what makes it drive like a car.

## What's next (not in this build)

- **Global leaderboard** — Supabase wired in (`.env` already set up). A `lap_times` table + submit-on-finish.
- **Ghost replay** — record your best lap, race a translucent ghost of it.
- **Mobile** — touch joystick + pedals (PWA).
- **Deploy** — Vercel.

`.env` holds Supabase keys (`VITE_*`, browser-safe) and an ElevenLabs key (secret, build-time only — not used yet). It's gitignored.
