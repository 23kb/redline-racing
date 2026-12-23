# 🏁 REDLINE

**Racing on the real Laguna Seca, in your browser.** Start last and pass five rivals, or chase your own ghost in time trial. Arcade handling: grippy, weighty, forgiving, with handbrake slides when you ask for them. Yes, you drive over the Corkscrew.

Built with React, three.js (R3F) and Rapier. The car, track, sky and sound samples are real assets. The physics, rival drivers, smoke, skid marks and signs are code.

Inspired by [APEX](https://apex-racing-v1.vercel.app/) by [@mustache_dev](https://x.com/mustache_dev).

**Live:** https://redline-racing.vercel.app

---

## Run it

```bash
npm install
npm run dev
```

Open the printed `localhost` URL, type a name, click **DRIVE**.

## Controls

| Key | Gamepad | Action |
|-----|---------|--------|
| `W` / `↑` | Right trigger | Throttle |
| `S` / `↓` | Left trigger | Brake, then reverse |
| `A` `D` / `←` `→` | Left stick | Steer |
| `Space` | A | Handbrake |
| `R` | Y | Back on the track |
| `T` | | Restart |
| `C` | | Camera: chase, far, hood |
| `P` | | Car setup |
| `M` | | Mute |
| `Esc` | Start | Pause |

## Leaderboard

Fastest-lap board backed by Supabase (anonymous reads and writes, RLS-protected). Without a backend it shows the computer drivers and your own best lap. To wire your own backend, set `VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY` and create the table (SQL in `HANDOFF.md`).

## Tuning the feel

Press `P` for live sliders: power, grip, downforce, steering help and more. They change your car only. Defaults are in `src/game/config.js`.

If keyboard steering feels too guided, turn **Steering help** down.

## Checks

```bash
node test-physics.mjs     # the car: acceleration, braking, cornering, handbrake
node test-race.mjs        # full races on the real track, no browser needed
npm run build && npm run lint
```

## Deploy (Vercel)

Zero-config Vite preset — build `npm run build`, output `dist`. Env vars (all optional): only `VITE_SUPABASE_*` reach the browser. Secrets like API keys must never be `VITE_`-prefixed.

Deep dive: [`HANDOFF.md`](HANDOFF.md) has the code map, conventions and known gaps.
