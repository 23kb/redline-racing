import { telemetry } from '../state/telemetry'

// Fully procedural audio — no sound files. Engine is synthesized from oscillators +
// filtered noise driven by RPM; tyres, impacts and UI are short synth one-shots.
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
  shiftBuf: null,
  _prevGear: 1,

  init() {
    if (this.ready) { this.resume(); return }
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    this.ctx = ctx

    const master = ctx.createGain()
    master.gain.value = this.muted ? 0 : 0.85
    master.connect(ctx.destination)
    this.master = master

    // --- engine: real sampled Ferrari (ElevenLabs). Three seamless loops (idle/low/high)
    // crossfaded + pitch-shifted by RPM, plus a one-shot upshift. Decoded async in loadEngine().
    this.loadEngine()

    // --- tyre screech: real sampled tyres (looped). skid.wav = tarmac squeal (drift/brake/
    // handbrake), tire.mp3 = off-tarmac gravel/dirt. Decoded async; gains driven in update().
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
      src.connect(g); g.connect(this.master); src.start()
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

  playShift() {
    if (!this.shiftBuf) return
    const ct = this.ctx.currentTime
    const s = this.ctx.createBufferSource(); s.buffer = this.shiftBuf
    const g = this.ctx.createGain(); g.gain.value = 0.45
    s.connect(g); g.connect(this.master)
    s.start(ct); s.stop(ct + this.shiftBuf.duration + 0.05)
  },

  // load + decode the sampled tyre sounds, wire them as always-running looped sources whose
  // gains are ducked to 0 until a skid/screech happens (set live in update()).
  async loadTyre() {
    const load = async (url) => this.ctx.decodeAudioData(await (await fetch(url)).arrayBuffer())
    try {
      const [skidBuf, dirtBuf] = await Promise.all([load('/audio/skid.wav'), load('/audio/dirt.mp3')])
      const mk = (buf) => {
        const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true
        const g = this.ctx.createGain(); g.gain.value = 0
        src.connect(g); g.connect(this.master); src.start()
        return { src, g }
      }
      this.tyre = { skid: mk(skidBuf), dirt: mk(dirtBuf) }
    } catch (e) {
      console.warn('[REDLINE] tyre audio failed to load', e)
    }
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

    // engine: crossfade the three sampled loops by RPM, pitch them with RPM (the per-gear RPM
    // sawtooth gives a realistic rev-up then drop on each shift), and blip the shift one-shot.
    if (this.engine) {
      const tri = (x, c, w) => Math.max(0, 1 - Math.abs(x - c) / w)
      const gi = tri(rpm, 0.0, 0.45)
      const gl = tri(rpm, 0.5, 0.45)
      const gh = tri(rpm, 1.0, 0.5)
      const sum = gi + gl + gh || 1
      const vol = 0.55 + thr * 0.25 // overall engine loudness (tune here if too loud/quiet)
      const E = this.engine
      E.idle.g.gain.setTargetAtTime((gi / sum) * vol, ct, 0.05)
      E.low.g.gain.setTargetAtTime((gl / sum) * vol, ct, 0.05)
      E.high.g.gain.setTargetAtTime((gh / sum) * vol, ct, 0.05)
      const rate = 0.88 + rpm * 0.42 // pitch range (0.88x..1.30x) — widen for more dramatic revs
      E.idle.src.playbackRate.setTargetAtTime(0.9 + rpm * 0.2, ct, 0.05)
      E.low.src.playbackRate.setTargetAtTime(rate, ct, 0.05)
      E.high.src.playbackRate.setTargetAtTime(rate, ct, 0.05)
      if (telemetry.gear > this._prevGear && telemetry.speed > 6) this.playShift()
      this._prevGear = telemetry.gear
    }

    if (this.tyre) {
      const sp = telemetry.speed, grounded = telemetry.grounded
      // SCREECH (skid.wav): ONLY when actually sliding sideways or handbraking — any surface.
      // Deadzone on drift so normal straight/cornering driving stays silent.
      let scr = 0
      if (grounded && sp > 14) {
        const slide = Math.max(0, telemetry.drift * 1.4 - 0.2)
        const hb = telemetry.handbrake ? Math.min(1, (sp - 18) / 50) : 0
        scr = Math.max(slide, hb)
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
