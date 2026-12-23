import { telemetry } from '../state/telemetry'

// Sampled audio engine — no synth instruments. Engine is three real Ferrari loops (idle/low/
// high) crossfaded + pitch-shifted by RPM; tyres are sampled skid/dirt loops; impacts and UI
// are short procedural one-shots. A master compressor tames peaks when layers stack.
let noiseBuffer = null
function getNoise(ctx) {
  if (noiseBuffer) return noiseBuffer
  const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  noiseBuffer = b
  return b
}

export const audio = {
  ctx: null,
  master: null,
  ready: false,
  muted: false,
  engine: null,
  tyre: null,
  wind: null,
  shiftBuf: null,
  _prevGear: 1,
  _lastShiftAt: -1,

  init() {
    if (this.ready) { this.resume(); return }
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    this.ctx = ctx

    const master = ctx.createGain()
    master.gain.value = this.muted ? 0 : 0.85
    // gentle bus compression so impact + redline + skid stacking never clips hard
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -14
    comp.knee.value = 25
    comp.ratio.value = 4
    comp.attack.value = 0.004
    comp.release.value = 0.2
    master.connect(comp)
    comp.connect(ctx.destination)
    this.master = master
    this.world = ctx.createGain()
    this.world.connect(master)

    // --- wind/road roar: filtered noise whose gain rises ~quadratically with speed.
    // The cheapest big win for the sense of velocity. Built here (noise buffer ready).
    const wSrc = ctx.createBufferSource(); wSrc.buffer = getNoise(ctx); wSrc.loop = true
    const wFil = ctx.createBiquadFilter(); wFil.type = 'lowpass'; wFil.frequency.value = 300; wFil.Q.value = 0.5
    const wGain = ctx.createGain(); wGain.gain.value = 0
    wSrc.connect(wFil); wFil.connect(wGain); wGain.connect(this.world); wSrc.start()
    this.wind = { src: wSrc, f: wFil, g: wGain }

    // --- engine bus: all three loops run through a shared lowpass ("load" — muffled
    // off-throttle, wide open under power) then a dip gain (momentary cut on upshifts).
    this.engFilt = ctx.createBiquadFilter()
    this.engFilt.type = 'lowpass'
    this.engFilt.frequency.value = 4000
    this.engFilt.Q.value = 0.7
    this.engBus = ctx.createGain()
    this.engFilt.connect(this.engBus)
    this.engBus.connect(this.world)

    // --- engine: real sampled Ferrari (ElevenLabs). Three seamless loops (idle/low/high)
    // crossfaded + pitch-shifted by RPM, plus a one-shot upshift. Decoded async in loadEngine().
    this.loadEngine()

    // --- tyre sounds: real sampled tyres (looped). skid.mp3 = tarmac squeal (drift/brake/
    // handbrake), dirt.mp3 = off-tarmac gravel/dirt. Decoded async; gains driven in update().
    this.loadTyre()

    this.ready = true
    window.__redlineImpact = (s) => this.impact(s)
    this.resume()
  },

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume()
  },

  // load + decode the sampled engine loops + shift one-shot. The three loops run continuously
  // (gain 0 until update() crossfades them by RPM); the shift buffer is played per gear-change.
  async loadEngine() {
    const load = async (url) => this.ctx.decodeAudioData(await (await fetch(url)).arrayBuffer())
    const mk = (buf) => {
      const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true
      const g = this.ctx.createGain(); g.gain.value = 0
      src.connect(g); g.connect(this.engFilt); src.start()
      return { src, g }
    }
    try {
      const [idle, low, high, shift] = await Promise.all([
        load('/audio/engine-idle.mp3'), load('/audio/engine-low.mp3'),
        load('/audio/engine-high.mp3'), load('/audio/engine-shift.mp3'),
      ])
      this.engine = { idle: mk(idle), low: mk(low), high: mk(high) }
      this.shiftBuf = shift
    } catch (e) {
      console.warn('[REDLINE] engine audio failed to load', e)
    }
  },

  playShift(vol = 0.45, rate = 1) {
    if (!this.shiftBuf) return
    const ct = this.ctx.currentTime
    const s = this.ctx.createBufferSource(); s.buffer = this.shiftBuf
    s.playbackRate.value = rate
    const g = this.ctx.createGain(); g.gain.value = vol
    s.connect(g); g.connect(this.world)
    s.start(ct); s.stop(ct + this.shiftBuf.duration + 0.05)
  },

  // load + decode the sampled tyre sounds, wire them as always-running looped sources whose
  // gains are ducked to 0 until a skid/screech happens (set live in update()).
  async loadTyre() {
    const load = async (url) => this.ctx.decodeAudioData(await (await fetch(url)).arrayBuffer())
    try {
      const [skidBuf, dirtBuf] = await Promise.all([load('/audio/skid.mp3'), load('/audio/dirt.mp3')])
      const mk = (buf) => {
        const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true
        const g = this.ctx.createGain(); g.gain.value = 0
        src.connect(g); g.connect(this.world); src.start()
        return { src, g }
      }
      this.tyre = { skid: mk(skidBuf), dirt: mk(dirtBuf) }
    } catch (e) {
      console.warn('[REDLINE] tyre audio failed to load', e)
    }
  },

  // the nearest rival, heard from where it is: distance sets the level, its revs set the pitch
  setRival(level, rpm, pan) {
    if (!this.engine || !this.ready) return
    if (!this.rival) {
      const src = this.ctx.createBufferSource(); src.buffer = this.engine.high.src.buffer; src.loop = true
      const g = this.ctx.createGain(); g.gain.value = 0
      const p = this.ctx.createStereoPanner()
      src.connect(g); g.connect(p); p.connect(this.world); src.start()
      this.rival = { src, g, p }
    }
    const ct = this.ctx.currentTime
    this.rival.g.gain.setTargetAtTime(level, ct, 0.08)
    this.rival.src.playbackRate.setTargetAtTime(0.7 + rpm * 0.62, ct, 0.06)
    this.rival.p.pan.setTargetAtTime(pan, ct, 0.08)
  },

  // everything except UI blips fades out in the menu and while paused
  setQuiet(q) {
    if (!this.ready || q === this._quiet) return
    this._quiet = q
    this.world.gain.setTargetAtTime(q ? 0 : 1, this.ctx.currentTime, 0.12)
  },

  setMuted(m) {
    this.muted = m
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.02)
  },

  update() {
    if (!this.ready) return
    const ct = this.ctx.currentTime
    const rpm = telemetry.rpm
    const thr = telemetry.throttle

    // engine: equal-power crossfade of the three sampled loops by RPM, nonlinear pitch
    // (climbs harder near redline — rev-happy), throttle-driven load filter, shift blips.
    if (this.engine) {
      const tri = (x, c, w) => Math.max(0, 1 - Math.abs(x - c) / w)
      const gi = tri(rpm, 0.0, 0.45)
      const gl = tri(rpm, 0.5, 0.45)
      const gh = tri(rpm, 1.0, 0.5)
      const sum = gi + gl + gh || 1
      // sqrt of the linear blend keeps loudness constant across the crossfade; the high
      // loop runs slightly hot because that's where the V8 scream lives, idle a touch tamer.
      const wi = Math.sqrt(gi / sum) * 0.85
      const wl = Math.sqrt(gl / sum)
      const wh = Math.sqrt(gh / sum) * 1.22
      const vol = 0.5 + thr * 0.3 // overall engine loudness rises with load
      const E = this.engine
      E.idle.g.gain.setTargetAtTime(wi * vol, ct, 0.05)
      E.low.g.gain.setTargetAtTime(wl * vol, ct, 0.05)
      E.high.g.gain.setTargetAtTime(wh * vol, ct, 0.05)
      // pitch: rpm^1.25 bends the curve upward near redline; range ~0.78x..1.46x
      const rev = Math.pow(rpm, 1.25)
      const rate = 0.78 + rev * 0.68
      E.idle.src.playbackRate.setTargetAtTime(0.9 + rpm * 0.18, ct, 0.05)
      E.low.src.playbackRate.setTargetAtTime(rate, ct, 0.05)
      E.high.src.playbackRate.setTargetAtTime(rate, ct, 0.05)
      // LOAD: throttle opens the filter — off-throttle = clearly muffled (exhaust closed),
      // full power = wide open. This is the biggest audible tell of the rework.
      this.engFilt.frequency.setTargetAtTime(500 + thr * 5500 + rpm * 1800, ct, 0.06)

      const gearUp = telemetry.gear > this._prevGear
      const gearDown = telemetry.gear < this._prevGear
      if ((gearUp || gearDown) && telemetry.speed > 6 && ct - this._lastShiftAt > 0.12) {
        if (gearUp) {
          this.playShift()
          // flat-shift style exhaust cut on upshifts: brief bus dip, recovers in ~140 ms
          const p = this.engBus.gain
          p.cancelScheduledValues(ct)
          p.setValueAtTime(0.45, ct)
          p.linearRampToValueAtTime(1, ct + 0.14)
        } else {
          this.playShift(0.3, 0.85)
        }
        this._lastShiftAt = ct
      }
      this._prevGear = telemetry.gear
    }

    // wind/road roar: loudness ~ speed², filter opens with speed (deeper hum → rush)
    if (this.wind) {
      const k = Math.min(1, telemetry.speed / 180)
      this.wind.g.gain.setTargetAtTime(k * k * 0.42, ct, 0.12)
      this.wind.f.frequency.setTargetAtTime(260 + telemetry.speed * 9, ct, 0.15)
    }

    if (this.tyre) {
      const sp = telemetry.speed, grounded = telemetry.grounded
      // SCREECH (skid.wav): ONLY when actually sliding sideways or handbraking — any surface.
      // Deadzone on drift so normal straight/cornering driving stays silent.
      let scr = 0
      if (grounded && sp > 5) {
        scr = Math.max(0, telemetry.skid * 1.15 - 0.12) // the tyres' own slip, so it squeals at the limit
      }
      scr = Math.max(0, Math.min(1, scr))
      this.tyre.skid.g.gain.setTargetAtTime(scr * 0.9, ct, 0.05)
      this.tyre.skid.src.playbackRate.setTargetAtTime(0.92 + scr * 0.3, ct, 0.08)
      // DIRT ROLL (dirt.mp3): tyres crunching on dirt whenever driving off-tarmac — not a screech,
      // present independent of sliding, scales with speed.
      const onDirt = telemetry.offTrack && grounded && sp > 5
      const dirtLevel = onDirt ? Math.min(0.6, 0.15 + (sp / 180) * 0.55) : 0
      this.tyre.dirt.g.gain.setTargetAtTime(dirtLevel, ct, 0.08)
    }
  },

  blip(freq, dur = 0.12, type = 'sine', vol = 0.3, glide = 0) {
    if (!this.ready) return
    const ct = this.ctx.currentTime
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = freq
    if (glide) o.frequency.exponentialRampToValueAtTime(freq * glide, ct + dur)
    const g = this.ctx.createGain()
    o.connect(g); g.connect(this.master)
    g.gain.setValueAtTime(0, ct)
    g.gain.linearRampToValueAtTime(vol, ct + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0008, ct + dur)
    o.start(ct); o.stop(ct + dur + 0.03)
  },

  tick() { this.blip(760, 0.09, 'sine', 0.28) },
  go() { this.blip(1180, 0.5, 'triangle', 0.45, 1.25) },
  accept() { this.blip(620, 0.07, 'square', 0.2); setTimeout(() => this.blip(900, 0.1, 'square', 0.2), 55) },
  lap() { this.blip(700, 0.1, 'triangle', 0.32); setTimeout(() => this.blip(1050, 0.16, 'triangle', 0.32), 90) },
  pb() { [523, 659, 784, 1047].forEach((n, i) => setTimeout(() => this.blip(n, 0.22, 'triangle', 0.34), i * 110)) },

  impact(strength = 0.3) {
    if (!this.ready) return
    const ct = this.ctx.currentTime
    const s = this.ctx.createBufferSource(); s.buffer = getNoise(this.ctx)
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500 + strength * 1600
    const g = this.ctx.createGain()
    s.connect(lp); lp.connect(g); g.connect(this.master)
    const v = Math.min(0.5, 0.14 + strength)
    g.gain.setValueAtTime(v, ct)
    g.gain.exponentialRampToValueAtTime(0.001, ct + 0.18)
    s.start(ct); s.stop(ct + 0.22)
  },
}
