/*
 * Scrimshaw synth: Web Audio instruments in the spirit of early-90s sound modules.
 *
 * Ported from Scrimshaw Jukebox (docs/audio/reference/scrimshaw-jukebox.html, the `ScrimSynth`
 * script), simonw/tools commit 5fc8e8b, Apache-2.0 (docs/audio/reference/LICENSE-scrimshaw-apache-2.0.txt).
 * Modified for ShooterCoaster: TypeScript; the noise buffer, waveforms and plucked-string cache
 * live in a `SynthCore` shared by every track on one context; `createSynth` takes a `voicing`
 * ('jukebox' is the original mix bus, 'game' sits under the SFX) and returns `dispose()`;
 * `session.play` reuses one parameter object instead of allocating per note; the helpers, `makeIR` and one-note
 * access to the instruments and drums are exported for the arcade SFX bake (`audio/arcade/`); a session plays a score's
 * intensity layers (`layers.ts`) by ramping each voice's level gain, plus a low-pass when the score has layers; the game
 * voicing's panners take a mono voice up to stereo first (`upmixPanner`).
 * The original instruments are unchanged, but for the world palette's marks (`'` `\` `/`, #1513) where a score writes them. The arcade palette (`fmbass` … `rain`, `bigkick` … `glitch`, marked below) is
 * ShooterCoaster's own, not from Scrimshaw.
 */

import { ARTICULATION, type CompiledSong, type ScoreEvent, type Section, type Voice } from './score'
import { LAYER_RAMP_S, LIFT, MAX_INTENSITY, layerSounds, liftHz } from './layers'

type Ctx = BaseAudioContext

interface PluckCfg {
  id: string
  b: number
  decay: number
  color: number
  dur: number
  hang: number
  dampTau: number
}

/** Per-context state every synth on that context shares. */
export interface SynthCore {
  ctx: Ctx
  nyq: number
  noise: AudioBuffer
  waves: Record<string, PeriodicWave>
  ks: Record<string, { buf: AudioBuffer; f0: number }>
  /** WaveShaper transfer curves, built once per context. */
  curves: Record<string, Float32Array<ArrayBuffer>>
}

/** Per-note options: brightness, attack/release overrides and glide (`from` Hz over `glide` s). */
interface NoteOpts {
  bright: number
  att: number | null
  rel: number | null
  glide: number
  from: number | null
  /** When a fall (`\`) or a stopping tape's bend starts: the pitch drops toward `fallTo` of itself by the note's end; 0 for none. */
  fallAt: number
  fallTo: number
  /** A palm mute or dead chop (`'`): instruments that know it play darker and damp at once. */
  mute: boolean
  /** A scoop (`/`): `from` is the scoop's start, not a `~` glide's. */
  scoop: boolean
}

/** A voice's channel effect between its notes and its level gain, built once per session. */
interface Insert {
  input: AudioNode
  output: AudioNode
  nodes: AudioNode[]
}

interface Instrument {
  rev: number
  level: number
  play(S: SynthCore, out: AudioNode, t: number, d: number, f: number, v: number, p: NoteOpts): void
  insert?(S: SynthCore, bright: number): Insert
}

interface Drum {
  rev: number
  level: number
  hit(S: SynthCore, out: AudioNode, t: number, v: number): void
}

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
/** A fall (`\`) ends an octave down; a scoop (`/`) starts three semitones under and rises in `SCOOP_S`. */
const FALL_TO = 0.5
const SCOOP_FROM = Math.pow(2, -3 / 12)
const SCOOP_S = 0.08
/** The longest attack bend an instrument puts on its own pitch (`whistle`'s 60 ms): a fall waits for it to settle. */
const ATTACK_BEND_S = 0.06

/**
 * When a fall (`\`) on a note of `d` s starts, after its onset: 40 % in, but never inside the pitch's settling (the
 * instrument's attack bend, or `glide` s of a scoop or slide), and always before the note's end.
 */
export function fallStart(d: number, glide: number): number {
  return Math.min(d * 0.8, Math.max(d * 0.4, ATTACK_BEND_S, glide))
}

/* --------------------------------------------------------------- helpers */
/**
 * A panner that copies a mono voice to both channels first, so centred it keeps its level (the spec's 'clamped-max' dips
 * it 3 dB): every game score and SFX was mixed through panners like this (standardized-audio-context's, #416).
 */
export function upmixPanner(ctx: BaseAudioContext, pan = 0): StereoPannerNode {
  const p = ctx.createStereoPanner()
  p.channelCount = 2
  p.channelCountMode = 'explicit'
  p.pan.value = pan
  return p
}
/** Nodes the arcade note being built has created so far (`ownedNote`); null for the original instruments. */
let collecting: AudioNode[] | null = null
function keep<T extends AudioNode>(n: T): T {
  if (collecting) collecting.push(n)
  return n
}
function G(S: SynthCore, v = 0) {
  const g = keep(S.ctx.createGain())
  g.gain.value = v
  return g
}
function F(S: SynthCore, type: BiquadFilterType, f: number, q = 0.7, gainDb?: number) {
  const b = keep(S.ctx.createBiquadFilter())
  b.type = type
  b.frequency.value = clamp(f, 10, S.nyq * 0.95)
  b.Q.value = q
  if (gainDb != null) b.gain.value = gainDb
  return b
}
function O(S: SynthCore, type: OscillatorType | PeriodicWave, f: number, t: number, stop: number, p?: NoteOpts | null, ratio = 1, detune = 0) {
  const o = keep(S.ctx.createOscillator())
  if (typeof type === 'string') o.type = type as OscillatorType
  else o.setPeriodicWave(type)
  const ff = clamp(f * ratio, 1, S.nyq * 0.98)
  if (p && p.from) {
    o.frequency.setValueAtTime(clamp(p.from * ratio, 1, S.nyq * 0.98), t)
    o.frequency.exponentialRampToValueAtTime(ff, t + p.glide)
  } else o.frequency.setValueAtTime(ff, t)
  if (p && p.fallAt) {
    o.frequency.setValueAtTime(ff, p.fallAt)
    o.frequency.exponentialRampToValueAtTime(Math.max(1, ff * p.fallTo), stop)
  }
  if (detune) o.detune.value = detune
  o.start(t)
  o.stop(stop)
  return o
}
/** Sustained envelope; returns the time the voice is silent. */
function adsr(param: AudioParam, t: number, d: number, { a = 0.01, dc = 0.1, s = 1, r = 0.1, peak = 1 }) {
  const tOn = t + a, tOff = Math.max(t + d, tOn + 0.003)
  param.setValueAtTime(0, t)
  param.linearRampToValueAtTime(peak, tOn)
  if (s < 1) param.setTargetAtTime(peak * s, tOn, Math.max(0.002, dc / 3))
  param.setTargetAtTime(0, tOff, Math.max(0.002, r / 4))
  return tOff + r * 1.8 + 0.03
}
interface PercOpts {
  a?: number
  tau?: number
  peak?: number
  damp?: number | null
  dampTau?: number
}
/** Struck envelope, with an optional damping time. */
function perc(param: AudioParam, t: number, { a = 0.002, tau = 0.3, peak = 1, damp = null, dampTau = 0.06 }: PercOpts) {
  param.setValueAtTime(0, t)
  param.linearRampToValueAtTime(peak, t + a)
  param.setTargetAtTime(0, t + a, Math.max(0.002, tau))
  let end = t + a + tau * 7
  if (damp != null && damp + dampTau * 7 < end) {
    const td = Math.max(damp, t + a + 0.002)
    param.setTargetAtTime(0, td, dampTau)
    end = td + dampTau * 7
  }
  return end
}
interface PartialOpts extends PercOpts {
  type?: OscillatorType
  bend?: number
  bendTau?: number
}
function partial(S: SynthCore, out: AudioNode, t: number, f: number, opt: PartialOpts) {
  if (f >= S.nyq * 0.9) return
  const g = G(S)
  g.connect(out)
  const end = perc(g.gain, t, opt)
  const o = O(S, opt.type || 'sine', f, t, end)
  if (opt.bend) {
    o.frequency.setValueAtTime(f * opt.bend, t)
    o.frequency.setTargetAtTime(f, t, opt.bendTau || 0.02)
  }
  o.connect(g)
  return end
}
interface NoiseOpts {
  type?: BiquadFilterType
  f?: number
  q?: number
  a?: number
  tau?: number
  peak?: number
}
function noise(S: SynthCore, out: AudioNode, t: number, { type = 'bandpass', f = 2000, q = 1, a = 0.001, tau = 0.01, peak = 0.1 }: NoiseOpts) {
  const src = keep(S.ctx.createBufferSource())
  src.buffer = S.noise
  src.loop = true
  const fl = F(S, type, f, q)
  const g = G(S)
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(peak, t + a)
  g.gain.setTargetAtTime(0, t + a, Math.max(0.001, tau))
  src.connect(fl).connect(g).connect(out)
  src.start(t, Math.random() * (S.noise.duration - 0.5))
  src.stop(t + a + tau * 7 + 0.01)
}
function noiseSrc(S: SynthCore, t: number, stop: number) {
  const src = keep(S.ctx.createBufferSource())
  src.buffer = S.noise
  src.loop = true
  src.start(t, Math.random() * (S.noise.duration - 0.5))
  src.stop(stop)
  return src
}
function vibrato(S: SynthCore, t: number, stop: number, targets: OscillatorNode[], { rate = 5, depth = 10, delay = 0.2, rise = 0.3 }) {
  const lfo = keep(S.ctx.createOscillator())
  lfo.frequency.value = rate * (0.94 + Math.random() * 0.12)
  const g = G(S)
  g.gain.setValueAtTime(0, t)
  g.gain.setValueAtTime(0, t + delay)
  g.gain.linearRampToValueAtTime(depth, t + delay + rise)
  lfo.connect(g)
  for (const o of targets) g.connect(o.detune)
  lfo.start(t)
  lfo.stop(stop)
}
function metal(S: SynthCore, out: AudioNode, t: number, stop: number, mult = 1) {
  const sum = G(S, 0.16)
  sum.connect(out)
  for (const f of [205.3, 304.4, 369.6, 522.7, 540, 800]) O(S, 'square', f * mult, t, stop).connect(sum)
  return sum
}

/* -------------------------------------------------------------- waveforms */
const WAVES: Record<string, number[]> = {
  organ: [1, .8, .5, .42, 0, .25, 0, .2],
  pipe: [1, .55, .32, .4, .08, .18, 0, .2, 0, .07, 0, .06],
  clarinet: [1, .05, .72, .04, .45, .02, .26, 0, .12, 0, .06],
  oboe: [.5, 1, .85, .5, .36, .22, .15, .1, .06],
  bassoon: [.45, 1, .78, .56, .42, .3, .22, .14, .1, .06],
  reed: [1, .55, .45, .32, .3, .22, .18, .13, .11, .08, .06, .05],
  horn: [1, .5, .3, .18, .1, .05],
  /** A 30 % pulse (the melodica's reed): harmonic n at sin(0.3πn)/n. */
  pulse30: Array.from({ length: 16 }, (_, i) => Math.abs(Math.sin(Math.PI * (i + 1) * .3)) / (i + 1)),
}
function wave(S: SynthCore, name: string) {
  if (!S.waves[name]) {
    const h = WAVES[name], n = h.length + 1
    const re = new Float32Array(n), im = new Float32Array(n)
    h.forEach((a, i) => { im[i + 1] = a })
    S.waves[name] = S.ctx.createPeriodicWave(re, im)
  }
  return S.waves[name]
}

/* -------------------------------------------- plucked strings (Karplus-Strong) */
function ks(S: SynthCore, f: number, cfg: PluckCfg) {
  const sr = S.ctx.sampleRate
  const N = Math.max(2, Math.floor(sr / f - cfg.b))
  const key = cfg.id + ':' + N
  let e = S.ks[key]
  if (!e) {
    const len = Math.floor(sr * cfg.dur)
    const buf = S.ctx.createBuffer(1, len, sr)
    const y = buf.getChannelData(0)
    let lp = 0, mean = 0
    for (let i = 0; i < N; i++) { lp += (1 - cfg.color) * ((Math.random() * 2 - 1) - lp); y[i] = lp; mean += lp }
    mean /= N
    let pk = 1e-6
    for (let i = 0; i < N; i++) { y[i] -= mean; pk = Math.max(pk, Math.abs(y[i])) }
    for (let i = 0; i < N; i++) y[i] /= pk
    const b = cfg.b, dk = cfg.decay
    for (let i = N; i < len; i++) y[i] = dk * ((1 - b) * y[i - N] + b * (i - N - 1 >= 0 ? y[i - N - 1] : 0))
    const fade = Math.floor(len * 0.25)
    for (let i = 0; i < fade; i++) { const k = i / fade; y[len - fade + i] *= (1 - k) * (1 - k) }
    e = S.ks[key] = { buf, f0: sr / (N + b) }
  }
  return e
}
/** Plays the plucked string; returns the time its source stops. `p` (the world palette's) bends it for a scoop, fall or mute. */
function pluck(S: SynthCore, out: AudioNode, t: number, d: number, f: number, v: number, cfg: PluckCfg, chain: AudioNode[], p?: NoteOpts) {
  const e = ks(S, f, cfg)
  const src = keep(S.ctx.createBufferSource())
  src.buffer = e.buf
  const rate = f / e.f0
  src.playbackRate.value = rate
  const g = G(S)
  const mute = !!p && p.mute
  const end = perc(g.gain, t, { a: 0.001, tau: 50, peak: v, damp: t + d + (mute ? 0 : cfg.hang), dampTau: mute ? .02 : cfg.dampTau })
  if (p && p.from) {
    src.playbackRate.setValueAtTime(rate * p.from / f, t)
    src.playbackRate.exponentialRampToValueAtTime(rate, t + p.glide)
  }
  if (p && p.fallAt) {
    src.playbackRate.setValueAtTime(rate, p.fallAt)
    src.playbackRate.exponentialRampToValueAtTime(rate * p.fallTo, end)
  }
  let node: AudioNode = src
  for (const n of chain) { node.connect(n); node = n }
  node.connect(g).connect(out)
  const stop = Math.min(end, t + e.buf.duration / rate)
  src.start(t)
  src.stop(stop)
  return stop
}

const PLUCK: Record<string, PluckCfg> = {
  harp: { id: 'harp', b: .45, decay: .9985, color: .55, dur: 2.8, hang: 1.4, dampTau: .25 },
  guitar: { id: 'gtr', b: .38, decay: .997, color: .4, dur: 1.9, hang: .2, dampTau: .06 },
  banjo: { id: 'banjo', b: .18, decay: .988, color: .05, dur: 1.1, hang: .1, dampTau: .05 },
  harpsichord: { id: 'hpsi', b: .14, decay: .994, color: 0, dur: 1.6, hang: .12, dampTau: .05 },
  pizz: { id: 'pizz', b: .5, decay: .982, color: .6, dur: .8, hang: .15, dampTau: .05 },
  upright: { id: 'upr', b: .5, decay: .996, color: .7, dur: 1.7, hang: .04, dampTau: .07 },
  twang: { id: 'twang', b: .26, decay: .9965, color: .15, dur: 2.2, hang: .3, dampTau: .07 },
}

/* ------------------------------------------------------------ instruments */
const INST: Record<string, Instrument> = {
  steeldrum: { rev: 0.22, level: 0.66, play(S, out, t, d, f, v, p) {
    const tau = clamp(0.5 * Math.pow(440 / f, 0.45), 0.15, 1.1)
    const lp = F(S, 'lowpass', 5200 * p.bright, 0.5); lp.connect(out)
    const damp = t + d + 0.9
    for (const [r, a, tm, at] of [[1, 1, 1, .002], [1.0035, .32, 1.1, .002], [2, .52, .55, .016], [3, .17, .32, .004], [4.07, .06, .18, .002]])
      partial(S, lp, t, f * r, { a: at, tau: tau * tm, peak: v * a * 0.5, damp })
    noise(S, lp, t, { f: 2600, q: .8, tau: .006, peak: v * .05 })
  } },
  marimba: { rev: 0.18, level: 0.5, play(S, out, t, d, f, v, p) {
    const tau = clamp(0.26 * Math.sqrt(330 / f), 0.08, 0.6)
    partial(S, out, t, f, { a: .002, tau, peak: v * .8 })
    partial(S, out, t, f * 3.98, { a: .001, tau: tau * .18, peak: v * .22 * p.bright })
    partial(S, out, t, f * 9.9, { a: .001, tau: tau * .05, peak: v * .05 * p.bright })
    noise(S, out, t, { f: f * 2.5, q: 1.2, tau: .004, peak: v * .06 })
  } },
  vibes: { rev: 0.35, level: 0.4, play(S, out, t, d, f, v, p) {
    const trem = G(S, 0.82); trem.connect(out)
    const tau = clamp(1.1 * Math.pow(440 / f, 0.3), 0.4, 1.8)
    const end = t + Math.min(tau * 7, d + 2.2)
    const lfo = S.ctx.createOscillator(); lfo.frequency.value = 5.2
    const lg = G(S, 0.18); lfo.connect(lg).connect(trem.gain); lfo.start(t); lfo.stop(end)
    partial(S, trem, t, f, { a: .002, tau, peak: v * .7, damp: t + d + 1.2, dampTau: .2 })
    partial(S, trem, t, f * 4, { a: .001, tau: .18, peak: v * .14 * p.bright })
    noise(S, trem, t, { f: f * 3, q: 1, tau: .004, peak: v * .03 })
  } },
  celesta: { rev: 0.35, level: 0.63, play(S, out, t, d, f, v, p) {
    const tau = clamp(0.55 * Math.pow(440 / f, 0.3), 0.2, 0.9)
    partial(S, out, t, f, { a: .002, tau, peak: v * .7 })
    partial(S, out, t, f * 2, { a: .001, tau: tau * .4, peak: v * .14 })
    partial(S, out, t, f * 4.02, { a: .001, tau: tau * .12, peak: v * .1 * p.bright })
    noise(S, out, t, { f: 5000, q: 1, tau: .003, peak: v * .04 })
  } },
  glock: { rev: 0.35, level: 0.53, play(S, out, t, d, f, v, p) {
    partial(S, out, t, f, { a: .001, tau: .7, peak: v * .6 })
    partial(S, out, t, f * 2.76, { a: .001, tau: .22, peak: v * .25 * p.bright })
    partial(S, out, t, f * 5.4, { a: .001, tau: .07, peak: v * .14 * p.bright })
    partial(S, out, t, f * 8.93, { a: .001, tau: .03, peak: v * .06 * p.bright })
  } },
  xylophone: { rev: 0.2, level: 0.72, play(S, out, t, d, f, v, p) {
    const tau = clamp(0.13 * Math.sqrt(440 / f), 0.05, 0.25)
    partial(S, out, t, f, { a: .001, tau, peak: v * .75 })
    partial(S, out, t, f * 3, { a: .001, tau: tau * .4, peak: v * .35 * p.bright })
    partial(S, out, t, f * 6, { a: .001, tau: tau * .15, peak: v * .1 * p.bright })
    noise(S, out, t, { f: 4000, q: 1, tau: .004, peak: v * .1 })
  } },
  musicbox: { rev: 0.4, level: 0.64, play(S, out, t, d, f, v, p) {
    partial(S, out, t, f, { a: .001, tau: .5, peak: v * .7 })
    partial(S, out, t, f * 3, { a: .001, tau: .12, peak: v * .12 })
    partial(S, out, t, f * 5.2, { a: .001, tau: .05, peak: v * .06 * p.bright })
    noise(S, out, t, { f: 7000, q: 2, tau: .002, peak: v * .05 })
  } },
  bell: { rev: 0.45, level: 0.71, play(S, out, t, d, f, v) {
    const damp = t + d + 3
    for (const [r, a, tau] of [[.5, .35, 3.5], [1, 1, 2.4], [1.19, .55, 1.7], [1.5, .38, 1.4], [2, .45, 1.1], [2.52, .22, .8], [3.01, .16, .55], [4.1, .08, .35]])
      partial(S, out, t, f * r, { a: .002, tau, peak: v * a * .35, damp, dampTau: .4 })
    noise(S, out, t, { f: f * 4, q: 1, tau: .01, peak: v * .05 })
  } },
  organ: { rev: 0.15, level: 0.98, play(S, out, t, d, f, v, p) {
    const g = G(S); const lp = F(S, 'lowpass', 5500 * p.bright, 0.5)
    lp.connect(g).connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .005, r: p.rel || .06, peak: v * .5 })
    const o = O(S, wave(S, 'organ'), f, t, end, p); o.connect(lp)
    vibrato(S, t, end, [o], { rate: 6.3, depth: 5, delay: 0, rise: .05 })
    noise(S, out, t, { type: 'lowpass', f: 2500, q: .5, tau: .002, peak: v * .1 })
  } },
  pipe: { rev: 0.55, level: 1.01, play(S, out, t, d, f, v, p) {
    const g = G(S); const lp = F(S, 'lowpass', 4200 * p.bright, 0.5)
    lp.connect(g).connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .06, r: p.rel || .28, peak: v * .38 })
    O(S, wave(S, 'pipe'), f, t, end, p).connect(lp)
    const sub = G(S, .45); sub.connect(lp); O(S, 'sine', f, t, end, p, .5).connect(sub)
    noise(S, out, t, { f: f * 3, q: 2, a: .01, tau: .02, peak: v * .04 })
  } },
  strings: { rev: 0.4, level: 3.18, play(S, out, t, d, f, v, p) {
    const g = G(S); const lp = F(S, 'lowpass', Math.min(9000, (1300 + f * 2.6) * p.bright), 0.6)
    lp.connect(g).connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .16, dc: .3, s: .9, r: p.rel || .38, peak: v * .5 })
    const os = [-8, 0, 8].map((c) => { const o = O(S, 'sawtooth', f, t, end, p, 1, c); const og = G(S, .22); o.connect(og).connect(lp); return o })
    vibrato(S, t, end, os, { rate: 5.3, depth: 7, delay: .15, rise: .4 })
  } },
  pad: { rev: 0.5, level: 2.18, play(S, out, t, d, f, v, p) {
    const g = G(S); const lp = F(S, 'lowpass', (600 + f * 1.4) * p.bright, 0.9)
    lp.connect(g).connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .5, r: p.rel || 1.0, peak: v * .45 })
    for (const c of [-12, 0, 11]) { const og = G(S, .24); O(S, 'sawtooth', f, t, end, p, 1, c).connect(og).connect(lp) }
  } },
  choir: { rev: 0.5, level: 2.02, play(S, out, t, d, f, v, p) { choirVoice(S, out, t, d, f, v, p, [[730, 7, 1], [1090, 8, .55], [2440, 10, .25]]) } },
  voices: { rev: 0.5, level: 2.01, play(S, out, t, d, f, v, p) { choirVoice(S, out, t, d, f, v, p, [[380, 6, 1], [820, 8, .35], [2500, 10, .1]]) } },
  brass: { rev: 0.25, level: 0.83, play(S, out, t, d, f, v, p) {
    const g = G(S); const lp = F(S, 'lowpass', f, 1.3)
    lp.connect(g).connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .03, dc: .2, s: .85, r: p.rel || .12, peak: v * .42 })
    const pk = Math.min(11000, (f * 5 + 700) * p.bright * (0.55 + 0.45 * v))
    lp.frequency.setValueAtTime(f * 1.1, t)
    lp.frequency.linearRampToValueAtTime(pk, t + .06)
    lp.frequency.setTargetAtTime(f * 1.2 + (pk - f) * .5, t + .06, .2)
    const os = [-5, 5].map((c) => { const o = O(S, 'sawtooth', f, t, end, p, 1, c); o.connect(lp); return o })
    vibrato(S, t, end, os, { rate: 5.2, depth: 6, delay: .35, rise: .3 })
  } },
  trumpet: { rev: 0.25, level: 1.17, play(S, out, t, d, f, v, p) {
    const g = G(S); const lp = F(S, 'lowpass', f, 1.6)
    const pk2 = F(S, 'peaking', 1400, 1, 5)
    lp.connect(pk2).connect(g).connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .02, dc: .15, s: .8, r: p.rel || .09, peak: v * .4 })
    const pk = Math.min(12000, (f * 7 + 900) * p.bright * (0.5 + 0.5 * v))
    lp.frequency.setValueAtTime(f * 1.5, t)
    lp.frequency.linearRampToValueAtTime(pk, t + .04)
    lp.frequency.setTargetAtTime(f * 2 + (pk - f) * .45, t + .04, .15)
    const o = O(S, 'sawtooth', f, t, end, p); o.connect(lp)
    vibrato(S, t, end, [o], { rate: 5.6, depth: 11, delay: .25, rise: .25 })
  } },
  horn: { rev: 0.4, level: 0.7, play(S, out, t, d, f, v, p) {
    const g = G(S); const lp = F(S, 'lowpass', f * 2, 0.8)
    lp.connect(g).connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .06, dc: .3, s: .9, r: p.rel || .2, peak: v * .5 })
    lp.frequency.setValueAtTime(f * 1.2, t)
    lp.frequency.linearRampToValueAtTime(Math.min(6000, (f * 3 + 300) * p.bright), t + .08)
    const o1 = O(S, 'sawtooth', f, t, end, p); const g1 = G(S, .5); o1.connect(g1).connect(lp)
    const o2 = O(S, wave(S, 'horn'), f, t, end, p, 1, 4); o2.connect(lp)
    vibrato(S, t, end, [o1, o2], { rate: 4.8, depth: 5, delay: .4, rise: .4 })
  } },
  tuba: { rev: 0.2, level: 0.7, play(S, out, t, d, f, v, p) {
    const g = G(S); const lp = F(S, 'lowpass', (f * 3 + 150) * p.bright, 1.0)
    lp.connect(g).connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .035, dc: .2, s: .8, r: p.rel || .1, peak: v * .55 })
    O(S, 'sawtooth', f, t, end, p).connect(lp)
    const sg = G(S, .5); O(S, 'sine', f, t, end, p).connect(sg).connect(lp)
  } },
  flute: { rev: 0.38, level: 1.0, play(S, out, t, d, f, v, p) {
    const g = G(S); g.connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .055, dc: .15, s: .85, r: p.rel || .09, peak: v * .48 })
    const o1 = O(S, 'sine', f, t, end, p); const g1 = G(S, .75); o1.connect(g1).connect(g)
    const o2 = O(S, 'triangle', f, t, end, p); const g2 = G(S, .22 * p.bright); o2.connect(g2).connect(g)
    const o3 = O(S, 'sine', f, t, end, p, 2); const g3 = G(S, .07); o3.connect(g3).connect(g)
    vibrato(S, t, end, [o1, o2, o3], { rate: 5, depth: 13, delay: .22, rise: .35 })
    // breath
    const n = noiseSrc(S, t, end); const hp = F(S, 'bandpass', Math.min(f * 2.2, 9000), 0.7); const ng = G(S)
    ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(v * .05, t + .03)
    ng.gain.setTargetAtTime(v * .012, t + .03, .06); ng.gain.setTargetAtTime(0, Math.max(t + d, t + .04), .03)
    n.connect(hp).connect(ng).connect(out)
  } },
  clarinet: { rev: 0.3, level: 1.16, play(S, out, t, d, f, v, p) {
    const g = G(S); const lp = F(S, 'lowpass', Math.min(9000, 3000 * p.bright), 0.6)
    lp.connect(g).connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .035, dc: .2, s: .9, r: p.rel || .08, peak: v * .42 })
    const o = O(S, wave(S, 'clarinet'), f, t, end, p); o.connect(lp)
    vibrato(S, t, end, [o], { rate: 4.6, depth: 5, delay: .4, rise: .4 })
    noise(S, out, t, { f: f * 3, q: 1, a: .01, tau: .02, peak: v * .02 })
  } },
  oboe: { rev: 0.3, level: 1.98, play(S, out, t, d, f, v, p) {
    const g = G(S); const lp = F(S, 'lowpass', Math.min(9000, 3800 * p.bright), 0.6)
    lp.connect(g).connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .03, dc: .2, s: .9, r: p.rel || .08, peak: v * .36 })
    const o = O(S, wave(S, 'oboe'), f, t, end, p); o.connect(lp)
    vibrato(S, t, end, [o], { rate: 5.5, depth: 8, delay: .25, rise: .3 })
  } },
  bassoon: { rev: 0.25, level: 1.72, play(S, out, t, d, f, v, p) {
    const g = G(S); const lp = F(S, 'lowpass', Math.min(6000, 1700 * p.bright), 0.7)
    lp.connect(g).connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .04, dc: .2, s: .85, r: p.rel || .08, peak: v * .45 })
    const o = O(S, wave(S, 'bassoon'), f, t, end, p); o.connect(lp)
    vibrato(S, t, end, [o], { rate: 5, depth: 5, delay: .35, rise: .3 })
  } },
  accordion: { rev: 0.22, level: 2.06, play(S, out, t, d, f, v, p) {
    const g = G(S); const lp = F(S, 'lowpass', Math.min(9000, (2600 + f) * p.bright), 0.7)
    lp.connect(g).connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .025, dc: .2, s: .92, r: p.rel || .07, peak: v * .4 })
    ;[0, 15, -13].forEach((c, i) => { const og = G(S, i ? .28 : .36); O(S, wave(S, 'reed'), f, t, end, p, 1, c).connect(og).connect(lp) })
  } },
  fiddle: { rev: 0.3, level: 0.93, play(S, out, t, d, f, v, p) {
    const g = G(S); const body = F(S, 'peaking', 2800, 1.2, 6); const body2 = F(S, 'peaking', 480, 1.5, 4)
    const lp = F(S, 'lowpass', 6500 * p.bright, 0.6)
    body.connect(body2).connect(lp).connect(g).connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .06, dc: .2, s: .9, r: p.rel || .14, peak: v * .3 })
    const os = [-4, 4].map((c) => { const o = O(S, 'sawtooth', f, t, end, p, 1, c); o.connect(body); return o })
    vibrato(S, t, end, os, { rate: 5.8, depth: 14, delay: .18, rise: .25 })
    noise(S, out, t, { type: 'highpass', f: 3000, q: .5, a: .01, tau: .03, peak: v * .03 })
  } },
  harp: { rev: 0.45, level: 1.07, play(S, out, t, d, f, v, p) {
    pluck(S, out, t, d, f, v * .55, PLUCK.harp, [F(S, 'lowpass', 3500 * p.bright, .5)])
    partial(S, out, t, f, { a: .003, tau: .9, peak: v * .12 })
  } },
  guitar: { rev: 0.25, level: 1.53, play(S, out, t, d, f, v, p) {
    // only the world palette's marks reach the original's pluck: it never followed a `~` glide
    const marked = p.scoop || p.mute || p.fallAt
    if (marked && !p.scoop) p.from = null
    pluck(S, out, t, d, f, v * .55, PLUCK.guitar, [F(S, 'lowpass', 4200 * p.bright, .5), F(S, 'peaking', 220, 1, 3)], marked ? p : undefined)
  } },
  banjo: { rev: 0.18, level: 1.18, play(S, out, t, d, f, v) {
    pluck(S, out, t, d, f, v * .5, PLUCK.banjo, [F(S, 'highpass', 250, .5), F(S, 'peaking', 2500, 1.5, 5)])
  } },
  harpsichord: { rev: 0.3, level: 1.74, play(S, out, t, d, f, v, p) {
    const hp = F(S, 'highpass', 180, .5)
    pluck(S, out, t, d, f, v * .42, PLUCK.harpsichord, [hp])
    pluck(S, out, t, d, f * 2, v * .16 * p.bright, PLUCK.harpsichord, [F(S, 'highpass', 400, .5)])
  } },
  pizz: { rev: 0.35, level: 1.21, play(S, out, t, d, f, v, p) {
    pluck(S, out, t, d, f, v * .6, PLUCK.pizz, [F(S, 'lowpass', 2400 * p.bright, .6)])
    partial(S, out, t, f, { a: .002, tau: .12, peak: v * .18 })
  } },
  upright: { rev: 0.15, level: 0.72, play(S, out, t, d, f, v, p) {
    pluck(S, out, t, d, f, v * .5, PLUCK.upright, [F(S, 'lowpass', 1400 * p.bright, .6)])
    partial(S, out, t, f, { a: .004, tau: .5, peak: v * .45, damp: t + d + .04, dampTau: .07 })
    noise(S, out, t, { type: 'lowpass', f: 900, q: .5, tau: .01, peak: v * .12 })
  } },
  fretless: { rev: 0.12, level: 0.69, play(S, out, t, d, f, v, p) {
    const g = G(S); const lp = F(S, 'lowpass', 300, 3.2)
    lp.connect(g).connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .012, dc: .6, s: .72, r: p.rel || .08, peak: v * .6 })
    const top = Math.min(4000, (f * 4.5 + 250) * p.bright)
    lp.frequency.setValueAtTime(f * 1.2 + 80, t)
    lp.frequency.linearRampToValueAtTime(top, t + .07)
    lp.frequency.setTargetAtTime(f * 2.2 + 150, t + .07, .25)
    const o1 = O(S, 'sawtooth', f, t, end, p); const g1 = G(S, .38); o1.connect(g1).connect(lp)
    const o2 = O(S, 'sine', f, t, end, p); const g2 = G(S, .75); o2.connect(g2).connect(lp)
    vibrato(S, t, end, [o1, o2], { rate: 4.5, depth: 6, delay: .3, rise: .4 })
  } },
  synbass: { rev: 0.08, level: 0.76, play(S, out, t, d, f, v, p) {
    const g = G(S); const lp = F(S, 'lowpass', 300, 5)
    lp.connect(g).connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .003, dc: .35, s: .55, r: p.rel || .06, peak: v * .5 })
    lp.frequency.setValueAtTime(Math.min(5000, 2600 * p.bright * v), t)
    lp.frequency.setTargetAtTime(f * 2 + 80, t, .07)
    O(S, 'sawtooth', f, t, end, p).connect(lp)
    const sq = G(S, .5); O(S, 'square', f, t, end, p, 1, -6).connect(sq).connect(lp)
  } },
  timpani: { rev: 0.45, level: 0.53, play(S, out, t, d, f, v) {
    const damp = t + Math.max(d, .15) + .5
    partial(S, out, t, f, { a: .004, tau: .55, peak: v * .85, bend: 1.035, bendTau: .05, damp, dampTau: .15 })
    partial(S, out, t, f * 1.505, { a: .003, tau: .35, peak: v * .32, damp, dampTau: .15 })
    partial(S, out, t, f * 1.99, { a: .003, tau: .25, peak: v * .2, damp, dampTau: .15 })
    partial(S, out, t, f * 2.44, { a: .002, tau: .15, peak: v * .1 })
    noise(S, out, t, { type: 'lowpass', f: 500, q: .7, tau: .03, peak: v * .5 })
  } },
  chip: { rev: 0.15, level: 1.17, play(S, out, t, d, f, v, p) {
    const g = G(S); const lp = F(S, 'lowpass', 6000 * p.bright, .5); lp.connect(g).connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .003, dc: .1, s: .8, r: p.rel || .04, peak: v * .3 })
    const o = O(S, 'square', f, t, end, p); o.connect(lp)
    vibrato(S, t, end, [o], { rate: 6, depth: 12, delay: .25, rise: .1 })
  } },
}
const PLAIN_LEVEL: Record<string, number> = { sine: 0.94, triangle: 1.15, square: 0.78, saw: 1.35 }
for (const w of ['sine', 'square', 'saw', 'triangle']) {
  INST[w] = { rev: 0.2, level: PLAIN_LEVEL[w], play(S, out, t, d, f, v, p) {
    const g = G(S); const lp = F(S, 'lowpass', 8000 * p.bright, .5); lp.connect(g).connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .008, dc: .2, s: .85, r: p.rel || .08, peak: v * .4 })
    O(S, w === 'saw' ? 'sawtooth' : (w as OscillatorType), f, t, end, p).connect(lp)
  } }
}

/* ------------------------------------------------ arcade palette (ShooterCoaster) */
/** Each note disconnects every node it made once its last source has ended. */
function ownedNote(play: Instrument['play']): Instrument['play'] {
  return (S, out, t, d, f, v, p) => {
    const nodes: AudioNode[] = (collecting = [])
    try {
      play(S, out, t, d, f, v, p)
    } finally {
      collecting = null
      releaseWhenDone(nodes)
    }
  }
}
function ownedHit(hit: Drum['hit']): Drum['hit'] {
  return (S, out, t, v) => {
    const nodes: AudioNode[] = (collecting = [])
    try {
      hit(S, out, t, v)
    } finally {
      collecting = null
      releaseWhenDone(nodes)
    }
  }
}
function releaseWhenDone(nodes: AudioNode[]) {
  let live = 0
  const done = () => {
    if (--live === 0) for (const n of nodes) n.disconnect()
  }
  for (const n of nodes) {
    if (typeof (n as AudioScheduledSourceNode).stop !== 'function') continue
    live++
    ;(n as AudioScheduledSourceNode).onended = done
  }
}

/** Asymmetric tanh: odd and some even harmonics, like an overdriven amp; the cab's high-pass removes the DC it adds. */
function driveCurve(S: SynthCore) {
  let c = S.curves.drive
  if (!c) {
    const n = 4096, k = 7, bias = 0.18
    c = S.curves.drive = new Float32Array(n)
    const norm = Math.tanh(k + bias) - Math.tanh(bias)
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1
      c[i] = (Math.tanh(k * x + bias) - Math.tanh(bias)) / norm
    }
  }
  return c
}

/** Supersaw side voices (cents), JP-8000 style uneven spread; the seventh is the centre voice. */
const SUPERSAW_CENTS = [-37, -23, -11, 11, 23, 37]
/** Orchestra hit layers [ratio, cents, gain, wave]: brass saws, string saws an octave up, a square an octave down. */
const ORCH_LAYERS: [number, number, number, OscillatorType][] = [
  [1, -6, .32, 'sawtooth'], [1, 6, .32, 'sawtooth'], [2, -10, .2, 'sawtooth'], [2, 9, .2, 'sawtooth'], [.5, 0, .38, 'square'],
]
const CLAP909_TAPS = [0, .008, .017, .027]

const ARCADE: Record<string, Instrument> = {
  /** 2-op FM bass; the modulator runs at 3× because 1:1 and 2:1 put a sideband at 0 Hz (DC). */
  fmbass: { rev: 0.05, level: 0.86, play: ownedNote((S, out, t, d, f, v, p) => {
    const amp = G(S); const lp = F(S, 'lowpass', Math.min(4500, 2400 * p.bright), 0.7)
    lp.connect(amp).connect(out)
    const end = adsr(amp.gain, t, d, { a: p.att || .002, dc: .3, s: .62, r: p.rel || .05, peak: v * .6 })
    const car = O(S, 'sine', f, t, end, p); car.connect(lp)
    const mod = O(S, 'sine', f, t, end, p, 3)
    const index = G(S) // deviation in Hz = index × 3f: index 0.7–1.7 on the pluck, 0.2 sustained
    index.gain.setValueAtTime(f * (2 + 3 * v) * p.bright, t)
    index.gain.setTargetAtTime(f * .6, t, .055)
    mod.connect(index).connect(car.frequency)
    noise(S, out, t, { type: 'highpass', f: 1800, q: .5, tau: .003, peak: v * .14 })
  }) },
  supersaw: { rev: 0.3, level: 2.72, play: ownedNote((S, out, t, d, f, v, p) => {
    const amp = G(S); const hp = F(S, 'highpass', 140, .6); const lp = F(S, 'lowpass', f * 1.5, .9)
    lp.connect(hp).connect(amp).connect(out)
    const end = adsr(amp.gain, t, d, { a: p.att || .006, dc: .3, s: .85, r: p.rel || .18, peak: v * .32 })
    const top = Math.min(11000, (f * 7 + 1800) * p.bright * (.6 + .4 * v))
    lp.frequency.setValueAtTime(Math.min(top, f * 1.5), t)
    lp.frequency.linearRampToValueAtTime(top, t + .02)
    lp.frequency.setTargetAtTime(Math.min(top, f * 3 + 1600 * p.bright), t + .02, .22)
    const centre = G(S, .3); centre.connect(lp)
    const left = G(S, .17); const right = G(S, .17)
    const pl = keep(upmixPanner(S.ctx, -.55)); const pr = keep(upmixPanner(S.ctx, .55))
    left.connect(pl).connect(lp); right.connect(pr).connect(lp)
    const mid = O(S, 'sawtooth', f, t, end, p); mid.connect(centre)
    const oscs = [mid]
    for (let i = 0; i < SUPERSAW_CENTS.length; i++) {
      const o = O(S, 'sawtooth', f, t, end, p, 1, SUPERSAW_CENTS[i])
      o.connect(i % 2 ? right : left)
      oscs.push(o)
    }
    vibrato(S, t, end, oscs, { rate: 5.6, depth: 9, delay: .35, rise: .3 })
  }) },
  /** The amp and cab are a channel `insert`, so a `+` power chord distorts as one. */
  distguitar: {
    rev: 0.15, level: 0.43,
    play: ownedNote((S, out, t, d, f, v, p) => {
      const amp = G(S)
      // a palm mute: the strings darkened before the drive, so the amp chugs instead of ringing
      if (p.mute) amp.connect(F(S, 'lowpass', 650, .8)).connect(out)
      else amp.connect(out)
      const end = adsr(amp.gain, t, d, { a: p.att || .003, dc: .4, s: .9, r: p.rel || .06, peak: v * .5 })
      O(S, 'sawtooth', f, t, end, p, 1, -7).connect(amp)
      const sq = G(S, .6); O(S, 'square', f, t, end, p, 1, 7).connect(sq).connect(amp)
    }),
    insert(S, bright) {
      const tight = F(S, 'highpass', 110, .7)
      const drive = G(S, 1.6)
      const shaper = S.ctx.createWaveShaper()
      shaper.curve = driveCurve(S)
      shaper.oversample = '4x'
      // 24 dB/oct under the drop-tuned chug's B1 (62 Hz): the shaper's DC and a power chord's difference tone (B1+F#2 → 31 Hz)
      const lo1 = F(S, 'highpass', 56, .7), lo2 = F(S, 'highpass', 56, .7)
      const scoop = F(S, 'peaking', 520, .9, -4)
      const presence = F(S, 'peaking', 1900, 1.1, 3)
      const cab1 = F(S, 'lowpass', 4600 * bright, .8)
      const cab2 = F(S, 'lowpass', 6200 * bright, .6)
      const trim = G(S, .32)
      tight.connect(drive).connect(shaper).connect(lo1).connect(lo2).connect(scoop).connect(presence).connect(cab1).connect(cab2).connect(trim)
      return { input: tight, output: trim, nodes: [tight, drive, shaper, lo1, lo2, scoop, presence, cab1, cab2, trim] }
    },
  },
  orchhit: { rev: 0.4, level: 1.86, play: ownedNote((S, out, t, d, f, v, p) => {
    const amp = G(S); const lp = F(S, 'lowpass', f * 2, .9)
    lp.connect(amp).connect(out)
    const end = perc(amp.gain, t, { a: .004, tau: .15, peak: v * .5, damp: t + d + .04, dampTau: .05 })
    lp.frequency.setValueAtTime(Math.min(10000, (f * 8 + 2500) * p.bright), t)
    lp.frequency.setTargetAtTime(f * 2 + 500, t + .015, .1)
    for (const [ratio, cents, gain, type] of ORCH_LAYERS) {
      const g = G(S, gain); g.connect(lp)
      O(S, type, f, t, end, p, ratio, cents).connect(g)
    }
    noise(S, out, t, { f: 2400, q: .8, a: .001, tau: .018, peak: v * .22 })
  }) },
  synbrass: { rev: 0.25, level: 0.79, play: ownedNote((S, out, t, d, f, v, p) => {
    const amp = G(S); const lp = F(S, 'lowpass', f, 2.2)
    lp.connect(amp).connect(out)
    const end = adsr(amp.gain, t, d, { a: p.att || .025, dc: .25, s: .85, r: p.rel || .14, peak: v * .4 })
    const pk = Math.min(9000, (f * 4 + 900) * p.bright * (.6 + .4 * v))
    lp.frequency.setValueAtTime(f * 1.2, t)
    lp.frequency.linearRampToValueAtTime(pk, t + .07)
    lp.frequency.setTargetAtTime(f * 2.2 + (pk - f) * .35, t + .07, .25)
    const a = O(S, 'sawtooth', f, t, end, p, 1, -7)
    const b = O(S, 'sawtooth', f, t, end, p, 1, 7)
    if (!p.from) {
      a.frequency.setValueAtTime(f * .97, t); a.frequency.exponentialRampToValueAtTime(f, t + .045)
      b.frequency.setValueAtTime(f * .97, t); b.frequency.exponentialRampToValueAtTime(f, t + .045)
    }
    a.connect(lp); b.connect(lp)
    const sub = G(S, .3); O(S, 'square', f, t, end, p, .5).connect(sub).connect(lp)
    vibrato(S, t, end, [a, b], { rate: 5.4, depth: 7, delay: .3, rise: .3 })
  }) },
  riser: { rev: 0.45, level: 2.66, play: ownedNote((S, out, t, d, f, v, p) => { sweep(S, out, t, Math.max(d, .1), f, v, p.bright, true) }) },
  downlifter: { rev: 0.45, level: 2.72, play: ownedNote((S, out, t, d, f, v, p) => { sweep(S, out, t, Math.max(d, .1), f, v, p.bright, false) }) },
  /** Robot voice: a buzzy saw + square, no vibrato, through four formant band-passes gliding "oo" → "ah" on each note. */
  vocoder: { rev: 0.18, level: 2.2, play: ownedNote((S, out, t, d, f, v, p) => {
    const amp = G(S); amp.connect(out)
    const end = adsr(amp.gain, t, d, { a: p.att || .006, dc: .15, s: .8, r: p.rel || .06, peak: v * .5 })
    const src = G(S, 1)
    O(S, 'sawtooth', f, t, end, p).connect(src)
    const sq = G(S, .5); O(S, 'square', f, t, end, p, 1, 5).connect(sq).connect(src)
    const glide = t + Math.min(.12, d * .5)
    for (const [from, to, q, gain] of VOCODER_FORMANTS) {
      const bp = F(S, 'bandpass', from, q)
      bp.frequency.setValueAtTime(from, t)
      bp.frequency.exponentialRampToValueAtTime(to * p.bright, glide)
      const g = G(S, gain); src.connect(bp).connect(g).connect(amp)
    }
    const buzz = F(S, 'highpass', 2800, .7); const bg = G(S, .22 * p.bright); src.connect(buzz).connect(bg).connect(amp)
  }) },
  /** Reese bass: two saws ±19 cents beating against each other under a low-pass that bites on the attack, plus a sine sub. */
  reese: { rev: 0.06, level: 1.33, play: ownedNote((S, out, t, d, f, v, p) => {
    const amp = G(S); const top = Math.min(2400, f * 6 * p.bright * (.7 + .3 * v)); const lp = F(S, 'lowpass', f * 2, 1.4)
    lp.connect(amp).connect(out)
    const end = adsr(amp.gain, t, d, { a: p.att || .004, dc: .3, s: .9, r: p.rel || .07, peak: v * .42 })
    lp.frequency.setValueAtTime(f * 2, t)
    lp.frequency.linearRampToValueAtTime(top, t + .03)
    lp.frequency.setTargetAtTime(Math.max(f * 2, top * .5), t + .03, .25)
    for (const c of [-19, 19]) { const g = G(S, .5); O(S, 'sawtooth', f, t, end, p, 1, c).connect(g).connect(lp) }
    const sub = G(S, .5); O(S, 'sine', f, t, end, p).connect(sub).connect(amp)
  }) },
  /** Metallic FM bell / ping: a sine carrier, a modulator at the inharmonic 3.5×, the index falling with the ring. */
  fmbell: { rev: 0.35, level: 1.5, play: ownedNote((S, out, t, d, f, v, p) => {
    const amp = G(S); amp.connect(out)
    const tau = clamp(.6 * Math.sqrt(523 / f), .2, 1.1)
    const end = perc(amp.gain, t, { a: .001, tau, peak: v * .45, damp: t + d + tau, dampTau: .12 })
    const car = O(S, 'sine', f, t, end, p); car.connect(amp)
    const mod = O(S, 'sine', f, t, end, p, 3.5)
    const index = G(S)
    index.gain.setValueAtTime(f * (1.2 + 2.2 * v) * p.bright, t)
    index.gain.setTargetAtTime(f * .12, t, tau * .3)
    mod.connect(index).connect(car.frequency)
    partial(S, out, t, f * 2.76, { a: .001, tau: tau * .2, peak: v * .06 * p.bright })
  }) },
  /** A distant siren held for the note: a triangle wailing from the note up a fourth and back every ~1.7 s, band-limited and wet. */
  siren: { rev: 0.5, level: 0.7, play: ownedNote((S, out, t, d, f, v, p) => {
    const amp = G(S); const hp = F(S, 'highpass', 280, .7); const lp = F(S, 'lowpass', 2600 * p.bright, .7)
    hp.connect(lp).connect(amp).connect(out)
    const end = adsr(amp.gain, t, d, { a: p.att || Math.min(.6, d * .3), dc: .3, s: 1, r: p.rel || Math.min(.8, d * .3), peak: v * .3 })
    const o = O(S, 'triangle', f * 1.17, t, end); o.connect(hp)
    const lfo = O(S, 'sine', 1, t, end); lfo.frequency.setValueAtTime(.6, t)
    const depth = G(S, f * .17); lfo.connect(depth).connect(o.frequency)
  }) },
  /** City rain held for the note: hiss banded at 4–12× the note, with droplets ticking through it. */
  rain: { rev: 0.4, level: 1.55, play: ownedNote((S, out, t, d, f, v, p) => {
    const amp = G(S); const hp = F(S, 'highpass', clamp(f * 4, 1500, 9000), .5); const lp = F(S, 'lowpass', clamp(f * 12, 4000, 14000) * p.bright, .5)
    hp.connect(lp).connect(amp).connect(out)
    const end = adsr(amp.gain, t, d, { a: p.att || Math.min(.4, d * .25), dc: .2, s: 1, r: p.rel || Math.min(.5, d * .25), peak: v * .25 })
    noiseSrc(S, t, end).connect(hp)
    const drops = Math.min(16, Math.floor(d / .15))
    for (let i = 0; i < drops; i++) noise(S, out, t + Math.random() * d, { f: f * (4 + Math.random() * 4), q: 6, tau: .004, peak: v * .05 })
  }) },
}
/** `vocoder` formants [from Hz, to Hz, Q, gain]: "oo" gliding to "ah", and a fixed 3.4 kHz edge. */
const VOCODER_FORMANTS: [number, number, number, number][] = [[300, 730, 6, .6], [870, 1090, 8, .6], [2240, 2440, 8, .45], [3300, 3500, 7, .3]]
function sweep(S: SynthCore, out: AudioNode, t: number, dur: number, f: number, v: number, bright: number, up: boolean) {
  const lo = clamp(f / 2, 40, S.nyq * .4), hi = clamp(f * 8 * bright, 200, S.nyq * .45)
  const amp = G(S); const bp = F(S, 'bandpass', up ? lo : hi, 1.8)
  bp.connect(amp).connect(out)
  const end = t + dur + .2
  bp.frequency.setValueAtTime(up ? lo : hi, t)
  bp.frequency.exponentialRampToValueAtTime(up ? hi : lo, t + dur)
  if (up) {
    amp.gain.setValueAtTime(v * .01, t)
    amp.gain.exponentialRampToValueAtTime(v * .55, t + dur)
    amp.gain.setTargetAtTime(0, t + dur, .015)
  } else {
    amp.gain.setValueAtTime(0, t)
    amp.gain.linearRampToValueAtTime(v * .55, t + .01)
    amp.gain.exponentialRampToValueAtTime(v * .03, t + dur)
    amp.gain.setTargetAtTime(0, t + dur, .02)
  }
  noiseSrc(S, t, end).connect(bp)
  const tone = G(S, .1); tone.connect(bp)
  const o = O(S, 'sawtooth', up ? f / 2 : f, t, end)
  o.frequency.exponentialRampToValueAtTime(up ? f : f / 2, t + dur)
  o.connect(tone)
}
Object.assign(INST, ARCADE)

function choirVoice(S: SynthCore, out: AudioNode, t: number, d: number, f: number, v: number, p: NoteOpts, formants: number[][]) {
  const g = G(S); g.connect(out)
  const end = adsr(g.gain, t, d, { a: p.att || .28, dc: .3, s: .95, r: p.rel || .6, peak: v * 1.6 })
  const src = G(S, 1)
  const os = [-7, 6].map((c) => { const o = O(S, 'sawtooth', f, t, end, p, 1, c); const og = G(S, .5); o.connect(og).connect(src); return o })
  vibrato(S, t, end, os, { rate: 5.1, depth: 12, delay: .2, rise: .5 })
  for (const [ff, q, a] of formants) { const bp = F(S, 'bandpass', ff * (p.bright > 1 ? 1.1 : 1), q); const fg = G(S, a); src.connect(bp).connect(fg).connect(g) }
  const n = noiseSrc(S, t, end); const nb = F(S, 'bandpass', formants[1][0], 2); const ng = G(S, v * .04); n.connect(nb).connect(ng).connect(g)
}

/* ----------------------------------------------------------------- drums */
const DRUM: Record<string, Drum> = {
  kick: { rev: 0.05, level: 0.95, hit(S, out, t, v) {
    const g = G(S); g.connect(out)
    const end = perc(g.gain, t, { a: .003, tau: .13, peak: v * 1.0 })
    const o = O(S, 'sine', 150, t, end); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(46, t + .11)
    o.connect(g)
    noise(S, out, t, { type: 'lowpass', f: 3000, q: .5, tau: .003, peak: v * .28 })
  } },
  snare: { rev: 0.25, level: 1.12, hit(S, out, t, v) {
    noise(S, out, t, { type: 'highpass', f: 1100, q: .5, tau: .055, peak: v * .6 })
    noise(S, out, t, { type: 'bandpass', f: 4500, q: .8, tau: .03, peak: v * .25 })
    partial(S, out, t, 185, { type: 'triangle', a: .001, tau: .035, peak: v * .5, bend: 1.25, bendTau: .02 })
  } },
  rim: { rev: 0.2, level: 1.66, hit(S, out, t, v) {
    partial(S, out, t, 1650, { a: .001, tau: .007, peak: v * .5 })
    partial(S, out, t, 520, { a: .001, tau: .016, peak: v * .4 })
    noise(S, out, t, { f: 3200, q: 2, tau: .008, peak: v * .55 })
  } },
  hat: { rev: 0.1, level: 0.79, hit(S, out, t, v) { cymbal(S, out, t, v, .02, 7500, .5) } },
  ohat: { rev: 0.15, level: 0.56, hit(S, out, t, v) { cymbal(S, out, t, v, .13, 7000, .45) } },
  ride: { rev: 0.25, level: 1.65, hit(S, out, t, v) {
    const g = G(S); const bp = F(S, 'bandpass', 5500, .8); bp.connect(g).connect(out)
    const end = perc(g.gain, t, { a: .001, tau: .38, peak: v * .5 })
    metal(S, bp, t, end, 1.5)
    noise(S, out, t, { type: 'highpass', f: 8000, q: .5, tau: .2, peak: v * .07 })
  } },
  crash: { rev: 0.3, level: 0.75, hit(S, out, t, v) {
    noise(S, out, t, { type: 'highpass', f: 3500, q: .5, a: .002, tau: .55, peak: v * .4 })
    const g = G(S); const bp = F(S, 'bandpass', 4500, .7); bp.connect(g).connect(out)
    const end = perc(g.gain, t, { a: .002, tau: .45, peak: v * .35 })
    metal(S, bp, t, end, 1.1)
  } },
  shaker: { rev: 0.1, level: 1.21, hit(S, out, t, v) { noise(S, out, t, { f: 6500, q: 1.4, a: .012, tau: .025, peak: v * .55 }) } },
  tamb: { rev: 0.15, level: 0.76, hit(S, out, t, v) {
    noise(S, out, t, { type: 'highpass', f: 6500, q: .7, a: .002, tau: .05, peak: v * .45 })
    noise(S, out, t + .013, { f: 9000, q: 2, a: .001, tau: .06, peak: v * .25 })
  } },
  conga: { rev: 0.18, level: 0.84, hit(S, out, t, v) { hand(S, out, t, v, 340, .11) } },
  tumba: { rev: 0.18, level: 0.76, hit(S, out, t, v) { hand(S, out, t, v, 235, .15) } },
  bongo: { rev: 0.15, level: 0.91, hit(S, out, t, v) { hand(S, out, t, v, 520, .055) } },
  bongolo: { rev: 0.15, level: 0.82, hit(S, out, t, v) { hand(S, out, t, v, 395, .07) } },
  clave: { rev: 0.25, level: 0.83, hit(S, out, t, v) {
    partial(S, out, t, 2450, { a: .001, tau: .022, peak: v * .6 })
    noise(S, out, t, { f: 2450, q: 8, tau: .01, peak: v * .2 })
  } },
  block: { rev: 0.25, level: 0.98, hit(S, out, t, v) {
    partial(S, out, t, 880, { a: .001, tau: .028, peak: v * .6 })
    partial(S, out, t, 1460, { a: .001, tau: .014, peak: v * .25 })
    noise(S, out, t, { f: 900, q: 6, tau: .015, peak: v * .25 })
  } },
  cowbell: { rev: 0.2, level: 0.54, hit(S, out, t, v) {
    const g = G(S); const bp = F(S, 'bandpass', 820, 1.6); bp.connect(g).connect(out)
    const end = perc(g.gain, t, { a: .001, tau: .085, peak: v * .7 })
    O(S, 'square', 545, t, end).connect(bp); O(S, 'square', 815, t, end).connect(bp)
  } },
  guiro: { rev: 0.15, level: 3.85, hit(S, out, t, v) {
    for (let i = 0; i < 10; i++) noise(S, out, t + i * .016, { f: 2900, q: 2, tau: .004, peak: v * .32 * (.55 + .45 * i / 9) })
  } },
  tomlo: { rev: 0.25, level: 0.74, hit(S, out, t, v) { tom(S, out, t, v, 92) } },
  tommid: { rev: 0.25, level: 0.79, hit(S, out, t, v) { tom(S, out, t, v, 132) } },
  tomhi: { rev: 0.25, level: 0.83, hit(S, out, t, v) { tom(S, out, t, v, 182) } },
  bodhran: { rev: 0.2, level: 0.76, hit(S, out, t, v) {
    partial(S, out, t, 78, { a: .003, tau: .13, peak: v * .9, bend: 1.5, bendTau: .02 })
    partial(S, out, t, 128, { a: .002, tau: .05, peak: v * .25 })
    noise(S, out, t, { f: 420, q: 1, tau: .025, peak: v * .4 })
  } },
  timbale: { rev: 0.25, level: 0.74, hit(S, out, t, v) {
    partial(S, out, t, 430, { a: .001, tau: .2, peak: v * .5, bend: 1.08 })
    partial(S, out, t, 655, { a: .001, tau: .12, peak: v * .25 })
    noise(S, out, t, { type: 'highpass', f: 2000, q: .5, tau: .03, peak: v * .35 })
  } },
  tri: { rev: 0.4, level: 0.44, hit(S, out, t, v) {
    partial(S, out, t, 2650, { a: .001, tau: .7, peak: v * .22 })
    partial(S, out, t, 4140, { a: .001, tau: .4, peak: v * .1 })
    partial(S, out, t, 6320, { a: .001, tau: .22, peak: v * .07 })
  } },
  clap: { rev: 0.3, level: 3.57, hit(S, out, t, v) {
    for (const o of [0, .011, .022]) noise(S, out, t + o, { f: 1300, q: 1, tau: .006, peak: v * .5 })
    noise(S, out, t + .03, { f: 1200, q: .8, tau: .07, peak: v * .4 })
  } },
  gong: { rev: 0.6, level: 0.46, hit(S, out, t, v) {
    ;[[1, 1, 4], [1.48, .7, 3.2], [1.97, .6, 2.6], [2.34, .5, 2.2], [2.9, .35, 1.6], [3.6, .3, 1.3], [4.4, .2, 1]]
      .forEach(([r, a, tau], i) => partial(S, out, t, 72 * r, { a: i ? .25 : .02, tau, peak: v * a * .4 }))
    noise(S, out, t, { type: 'lowpass', f: 2000, q: .5, tau: .4, peak: v * .12 })
  } },
  thunder: { rev: 0.5, level: 2.38, hit(S, out, t, v) {
    const n = noiseSrc(S, t, t + 9); const lp = F(S, 'lowpass', 220, .5); const g = G(S)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 1.2, t + .35)
    g.gain.setTargetAtTime(v * .5, t + .35, .4); g.gain.setTargetAtTime(0, t + 1.6, 1.2)
    lp.frequency.setValueAtTime(600, t); lp.frequency.setTargetAtTime(160, t + .2, .8)
    n.connect(lp).connect(g).connect(out)
    noise(S, out, t + .05, { type: 'lowpass', f: 1400, q: .5, a: .01, tau: .2, peak: v * .35 })
  } },
  surf: { rev: 0.5, level: 1.42, hit(S, out, t, v) {
    const n = noiseSrc(S, t, t + 7); const lp = F(S, 'lowpass', 300, .4); const g = G(S)
    lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(1500, t + 1.5); lp.frequency.linearRampToValueAtTime(450, t + 4.5)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * .55, t + 1.5); g.gain.setTargetAtTime(0, t + 1.6, .9)
    n.connect(lp).connect(g).connect(out)
  } },
}
function cymbal(S: SynthCore, out: AudioNode, t: number, v: number, tau: number, hpf: number, pk: number) {
  const g = G(S); const hp = F(S, 'highpass', hpf, .6); const pkf = F(S, 'peaking', 10000, 1, 4)
  hp.connect(pkf).connect(g).connect(out)
  const end = perc(g.gain, t, { a: .001, tau, peak: v * pk })
  const n = noiseSrc(S, t, end); n.connect(hp)
  metal(S, hp, t, end, 1.0)
}
function hand(S: SynthCore, out: AudioNode, t: number, v: number, f: number, tau: number) {
  const slap = v > 0.95
  partial(S, out, t, f, { a: .002, tau: slap ? tau * .6 : tau, peak: v * .8, bend: 1.12, bendTau: .012 })
  partial(S, out, t, f * 1.52, { a: .001, tau: tau * .3, peak: v * .15 })
  noise(S, out, t, { f: slap ? 2600 : 1600, q: 1, tau: slap ? .02 : .008, peak: v * (slap ? .5 : .18) })
}
function tom(S: SynthCore, out: AudioNode, t: number, v: number, f: number) {
  partial(S, out, t, f, { a: .002, tau: .2, peak: v * .85, bend: 1.55, bendTau: .025 })
  partial(S, out, t, f * 1.6, { a: .001, tau: .06, peak: v * .15 })
  noise(S, out, t, { type: 'lowpass', f: 1600, q: .5, tau: .02, peak: v * .2 })
}

/* arcade kit (ShooterCoaster): 909-flavoured; each hit disconnects its nodes when its last source ends */
const ARCADE_DRUMS: Record<string, Drum> = {
  bigkick: { rev: 0.04, level: 0.95, hit: ownedHit((S, out, t, v) => {
    const g = G(S); g.connect(out)
    const end = perc(g.gain, t, { a: .002, tau: .16, peak: v, damp: t + .3, dampTau: .04 })
    const o = O(S, 'sine', 210, t, end)
    o.frequency.exponentialRampToValueAtTime(60, t + .045)
    o.frequency.exponentialRampToValueAtTime(50, t + .3)
    o.connect(g)
    partial(S, out, t, 120, { type: 'triangle', a: .001, tau: .022, peak: v * .3, bend: 1.8, bendTau: .01 })
    noise(S, out, t, { type: 'highpass', f: 2500, q: .5, tau: .004, peak: v * .3 })
  }) },
  gatesnare: { rev: 0.08, level: 1.0, hit: ownedHit((S, out, t, v) => {
    partial(S, out, t, 190, { type: 'triangle', a: .001, tau: .06, peak: v * .6, bend: 1.3, bendTau: .015 })
    partial(S, out, t, 330, { a: .001, tau: .03, peak: v * .22 })
    noise(S, out, t, { type: 'highpass', f: 1500, q: .6, tau: .05, peak: v * .5 })
    const g = G(S); const hp = F(S, 'highpass', 600, .6); const lp = F(S, 'lowpass', 7000, .5)
    hp.connect(lp).connect(g).connect(out)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(v * .3, t + .012)
    g.gain.setTargetAtTime(v * .2, t + .012, .07)
    g.gain.setTargetAtTime(0, t + .22, .01)
    noiseSrc(S, t, t + .32).connect(hp)
  }) },
  hat909: { rev: 0.08, level: 0.56, hit: ownedHit((S, out, t, v) => { hat909(S, out, t, v, .028) }) },
  ohat909: { rev: 0.12, level: 0.43, hit: ownedHit((S, out, t, v) => { hat909(S, out, t, v, .2) }) },
  clap909: { rev: 0.2, level: 3.0, hit: ownedHit((S, out, t, v) => {
    for (const o of CLAP909_TAPS) noise(S, out, t + o, { f: 1150, q: 1.4, tau: .005, peak: v * .5 })
    noise(S, out, t + .027, { f: 1250, q: .9, tau: .1, peak: v * .42 })
    noise(S, out, t + .027, { type: 'highpass', f: 3000, q: .5, tau: .035, peak: v * .14 })
  }) },
  /** 808-style kick: a sine diving 150 → 52 Hz and booming at 48 Hz for ~0.45 s, with a click. Leave the bass room under it. */
  kick808: { rev: 0.03, level: 0.85, hit: ownedHit((S, out, t, v) => {
    const g = G(S); g.connect(out)
    const end = perc(g.gain, t, { a: .002, tau: .2, peak: v, damp: t + .5, dampTau: .05 })
    const o = O(S, 'sine', 150, t, end)
    o.frequency.exponentialRampToValueAtTime(52, t + .06)
    o.frequency.exponentialRampToValueAtTime(48, t + .4)
    o.connect(g)
    noise(S, out, t, { type: 'highpass', f: 3000, q: .5, tau: .002, peak: v * .2 })
  }) },
  /** Bitcrushed glitch: a square chirp jumping octaves and a noise burst through a 3-bit staircase, ~70 ms. */
  glitch: { rev: 0.1, level: 1.9, hit: ownedHit((S, out, t, v) => {
    const g = G(S); const crush = keep(S.ctx.createWaveShaper()); const hp = F(S, 'highpass', 400, .7)
    crush.curve = crushCurve(S, 3)
    crush.connect(hp).connect(g).connect(out)
    const end = perc(g.gain, t, { a: .0005, tau: .03, peak: v * .5, damp: t + .07, dampTau: .006 })
    const o = O(S, 'square', 1400, t, end)
    o.frequency.setValueAtTime(700, t + .018)
    o.frequency.setValueAtTime(2100, t + .036)
    const og = G(S, .6); o.connect(og).connect(crush)
    const ng = G(S, .45); noiseSrc(S, t, end).connect(ng).connect(crush)
  }) },
}
/** A `bits`-bit staircase, 2^(bits − 1) steps a side of 0: the `glitch` drum's (3 bits) and `crush=`'s. */
function crushCurve(S: SynthCore, bits: number) {
  const key = `bits${bits}`
  let c = S.curves[key]
  if (!c) {
    const n = 4096, steps = Math.pow(2, bits - 1)
    c = S.curves[key] = new Float32Array(n)
    for (let i = 0; i < n; i++) c[i] = Math.round(((i / (n - 1)) * 2 - 1) * steps) / steps
  }
  return c
}
/** More noise than ring; the 13.5 kHz roll-off stands in for the 909's 32 kHz samples. */
function hat909(S: SynthCore, out: AudioNode, t: number, v: number, tau: number) {
  const g = G(S); const hp = F(S, 'highpass', 6800, .7); const air = F(S, 'peaking', 10000, .9, 3); const top = F(S, 'lowpass', 13500, .7)
  hp.connect(air).connect(top).connect(g).connect(out)
  const end = perc(g.gain, t, { a: .0008, tau, peak: v * .55 })
  noiseSrc(S, t, end).connect(hp)
  metal(S, hp, t, end, 1.42)
}
Object.assign(DRUM, ARCADE_DRUMS)

/* ------------------------------------------- world palette (#1435, SOUND-BIBLE.md) */
/** The spring tank's dispersive all-passes, inside its feedback loop: the drip and boing of a guitar amp's spring. */
const SPRING_ALLPASS: [number, number][] = [[1450, 3], [1900, 4], [2600, 4], [3400, 5]]
/** A spring reverb tank on one voice: dry through, plus a dispersive feedback loop around a 37 ms delay. */
function springTank(S: SynthCore, wet: number): Insert {
  const input = G(S, 1), output = G(S, 1)
  const send = F(S, 'highpass', 280, .6)
  const sum = G(S, 1)
  const aps = SPRING_ALLPASS.map(([f, q]) => F(S, 'allpass', f, q))
  const delay = S.ctx.createDelay(0.1)
  delay.delayTime.value = 0.037
  const damp = F(S, 'lowpass', 3600, .5)
  const fb = G(S, 0.58)
  const ret = G(S, wet)
  input.connect(output)
  input.connect(send).connect(sum)
  let node: AudioNode = sum
  for (const ap of aps) { node.connect(ap); node = ap }
  node.connect(delay).connect(damp).connect(fb).connect(sum)
  damp.connect(ret).connect(output)
  return { input, output, nodes: [input, output, send, sum, ...aps, delay, damp, fb, ret] }
}

/** A voice's running LFO into `param` (stopped with its session: `stopSources`). */
function voiceLfo(S: SynthCore, rate: number, depth: number, param: AudioParam): AudioNode[] {
  const o = S.ctx.createOscillator(); o.frequency.value = rate
  const g = S.ctx.createGain(); g.gain.value = depth
  o.connect(g).connect(param)
  o.start()
  return [o, g]
}
/** The Rhodes' stereo tremolo: the voice panned side to side. */
function autopan(S: SynthCore, rate: number, width: number): Insert {
  const pan = S.ctx.createStereoPanner()
  return { input: pan, output: pan, nodes: [pan, ...voiceLfo(S, rate, width, pan.pan)] }
}
/** `trem=`: amplitude tremolo, the gain swinging `depth` around 1 − depth / 2. */
function tremolo(S: SynthCore, rate: number, depth: number): Insert {
  const g = S.ctx.createGain(); g.gain.value = 1 - depth / 2
  return { input: g, output: g, nodes: [g, ...voiceLfo(S, rate, depth / 2, g.gain)] }
}
/** `crush=`: a staircase of 2^(bits − 1) steps a side and a 4.5 kHz low-pass (the dust of a low sample rate, without its aliasing). */
function crusher(S: SynthCore, bits: number): Insert {
  const shaper = S.ctx.createWaveShaper()
  shaper.curve = crushCurve(S, bits)
  const lp = F(S, 'lowpass', 4500, .7)
  shaper.connect(lp)
  return { input: shaper, output: lp, nodes: [shaper, lp] }
}
/** A voice's echo time in `section`: `delay=` steps (default 3) at that section's tempo and `steps`. */
export function echoSeconds(v: Pick<Voice, 'delay'>, section: Pick<Section, 'tempo' | 'steps'>): number {
  return (v.delay ?? 3) * 60 / section.tempo / section.steps
}
/** A new section's echo time is reached in about 30 ms, a tape echo's motor catching up. */
const ECHO_RETIME_TAU_S = 0.01
/**
 * `echo=` and `>` throws: a tempo-synced delay, band-limited in its feedback loop like a tape echo; `send` is the throw's
 * fader. `seconds` is its time at the session's start, `longest` the longest any section of the song asks of it.
 */
function echo(S: SynthCore, seconds: number, longest: number, feedback: number, sendLevel: number) {
  const send = S.ctx.createGain(); send.gain.value = sendLevel
  const delay = S.ctx.createDelay(longest + .05); delay.delayTime.value = seconds
  const hp = F(S, 'highpass', 300, .6), lp = F(S, 'lowpass', 2800, .6)
  const fb = S.ctx.createGain(); fb.gain.value = feedback
  send.connect(delay).connect(hp).connect(lp).connect(fb).connect(delay)
  return { send, delay, output: lp as AudioNode, nodes: [send, delay, hp, lp, fb] }
}
/** Inserts one after another on a channel, as one. */
function series(...fx: Insert[]): Insert {
  for (let i = 1; i < fx.length; i++) fx[i - 1].output.connect(fx[i].input)
  return { input: fx[0].input, output: fx[fx.length - 1].output, nodes: fx.flatMap((f) => f.nodes) }
}
/** A unity gain: the echo's tap on a channel with no other insert. */
function passThrough(S: SynthCore): Insert {
  const g = G(S, 1)
  return { input: g, output: g, nodes: [g] }
}
function stopSources(nodes: AudioNode[]) {
  for (const n of nodes) if (typeof (n as AudioScheduledSourceNode).stop === 'function') (n as AudioScheduledSourceNode).stop()
}

const GLASS_PARTIALS: [number, number][] = [[1, 1], [2.01, .35], [3.02, .18]]
const DRONE_CENTS = [-9, 0, 8]

const WORLD: Record<string, Instrument> = {
  /** Baritone guitar: a bright-picked pluck through the amp's tremolo (5.2 Hz, the gain swinging 0.4–1), into its spring tank. */
  twang: {
    rev: 0.1, level: 1.76,
    play: ownedNote((S, out, t, d, f, v, p) => {
      pluck(S, out, t, d, f, v * .55, PLUCK.twang,
        [F(S, 'highpass', 70, .6), F(S, 'peaking', 1300, 1, 4), F(S, 'lowpass', 5200 * p.bright, .6)], p)
      // the pick's click goes through the tremolo now too: 0.17 at its 0.7 mean is the 0.12 it had beside it
      noise(S, out, t, { type: 'highpass', f: 2500, q: .5, tau: .003, peak: v * .17 * p.bright })
    }),
    insert(S) { return series(tremolo(S, 5.2, .6), springTank(S, 0.45)) },
  },
  /** Whistled lead: a sine scooping up into each note, breath noise banded on its pitch, a slow wide vibrato. */
  whistle: { rev: 0.35, level: 1.41, play: ownedNote((S, out, t, d, f, v, p) => {
    const amp = G(S); amp.connect(out)
    const end = adsr(amp.gain, t, d, { a: p.att || .04, dc: .1, s: .9, r: p.rel || .09, peak: v * .35 })
    const o = O(S, 'sine', f, t, end, p)
    if (!p.from) {
      o.frequency.setValueAtTime(f * .94, t)
      o.frequency.exponentialRampToValueAtTime(f, t + .06)
    }
    o.connect(amp)
    const bp = F(S, 'bandpass', f, 5); const breath = G(S, .05 * p.bright)
    noiseSrc(S, t, end).connect(bp).connect(breath).connect(amp)
    vibrato(S, t, end, [o], { rate: 4.6, depth: 22, delay: .25, rise: .4 })
  }) },
  /** Melodica: a 30 % pulse with a nasal formant near 1.2 kHz, a breathy attack and a little scoop under pressure. */
  melodica: { rev: 0.25, level: 1.17, play: ownedNote((S, out, t, d, f, v, p) => {
    const amp = G(S); const hp = F(S, 'highpass', 180, .6); const nose = F(S, 'peaking', 1200, 1.8, 7)
    const lp = F(S, 'lowpass', 4200 * p.bright, .6)
    hp.connect(nose).connect(lp).connect(amp).connect(out)
    const end = adsr(amp.gain, t, d, { a: p.att || .025, dc: .15, s: .85, r: p.rel || .07, peak: v * .3 })
    const o = O(S, wave(S, 'pulse30'), f, t, end, p)
    if (!p.from) {
      o.frequency.setValueAtTime(f * .985, t)
      o.frequency.exponentialRampToValueAtTime(f, t + .05)
    }
    o.connect(hp)
    const bp = F(S, 'bandpass', 1800, .8); const breath = G(S)
    perc(breath.gain, t, { a: .004, tau: .05, peak: v * .12 })
    noiseSrc(S, t, end).connect(bp).connect(breath).connect(amp)
    vibrato(S, t, end, [o], { rate: 5, depth: 6, delay: .4, rise: .3 })
  }) },
  /** Glass harmonica: sine partials at 1, 2.01 and 3.02 swelling in over ~80 ms, a beating twin on the fundamental. */
  glass: { rev: 0.5, level: 1.24, play: ownedNote((S, out, t, d, f, v, p) => {
    const amp = G(S); amp.connect(out)
    const end = adsr(amp.gain, t, d, { a: p.att || .08, dc: .5, s: .8, r: p.rel || .5, peak: v * .22 })
    for (const [ratio, gain] of GLASS_PARTIALS) {
      const g = G(S, gain); g.connect(amp)
      O(S, 'sine', f, t, end, p, ratio).connect(g)
    }
    const twin = G(S, .45); twin.connect(amp)
    O(S, 'sine', f + 1.3, t, end).connect(twin)
  }) },
  /** Rhodes: an FM tine (a 1:1 modulator whose index falls fast, harder with velocity), a 14:1 bell ping, through a slow autopan. */
  epiano: {
    rev: 0.2, level: 2.0,
    play: ownedNote((S, out, t, d, f, v, p) => {
      const amp = G(S); amp.connect(out)
      const end = adsr(amp.gain, t, d, { a: p.att || .002, dc: 1.4, s: .3, r: p.rel || .25, peak: v * .4 })
      const car = O(S, 'sine', f, t, end, p)
      const mod = O(S, 'sine', f, t, end, p)
      const index = G(S)
      index.gain.setValueAtTime(f * (1 + 1.8 * v) * p.bright, t)
      index.gain.setTargetAtTime(f * .12, t, .08)
      mod.connect(index).connect(car.frequency)
      car.connect(amp)
      partial(S, out, t, f * 14, { a: .0005, tau: .01, peak: v * .04 * p.bright })
    }),
    insert(S) { return autopan(S, 3.1, .5) },
  },
  /** Harmon-muted trumpet: the `trumpet`'s saw and opening filter, thinned under 450 Hz, a narrow +9 dB cup at 1.5 kHz, a buzzy attack. */
  mutetrumpet: { rev: 0.25, level: 1.2, play: ownedNote((S, out, t, d, f, v, p) => {
    const g = G(S); const lp = F(S, 'lowpass', f, 1.6); const hp = F(S, 'highpass', 450, .7); const cup = F(S, 'peaking', 1500, 2.2, 9)
    lp.connect(hp).connect(cup).connect(g).connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .015, dc: .15, s: .75, r: p.rel || .08, peak: v * .3 })
    const pk = Math.min(9000, (f * 6 + 1200) * p.bright * (.5 + .5 * v))
    lp.frequency.setValueAtTime(f * 1.5, t)
    lp.frequency.linearRampToValueAtTime(pk, t + .03)
    lp.frequency.setTargetAtTime(f * 2 + (pk - f) * .4, t + .03, .12)
    const o = O(S, 'sawtooth', f, t, end, p); o.connect(lp)
    noise(S, cup, t, { f: 1500, q: 2, tau: .012, peak: v * .12 })
    vibrato(S, t, end, [o], { rate: 5.2, depth: 9, delay: .3, rise: .3 })
  }) },
  /** A record's surface, held for the written note: a hiss wowing at 0.55 Hz, sparse clicks and the odd pop. */
  vinyl: { rev: 0.1, level: 2.5, play: ownedNote((S, out, t, d, f, v, p) => {
    const amp = G(S); const bp = F(S, 'bandpass', clamp(f * 6, 1500, 5000), .5); const lp = F(S, 'lowpass', 6000 * p.bright, .5)
    bp.connect(lp).connect(amp).connect(out)
    const end = adsr(amp.gain, t, d, { a: p.att || .05, dc: .2, s: 1, r: p.rel || .1, peak: v * .08 })
    noiseSrc(S, t, end).connect(bp)
    const wow = O(S, 'sine', .55, t, end); const wowDepth = G(S, 600); wow.connect(wowDepth).connect(bp.frequency)
    const clicks = Math.min(24, Math.floor(d * 7))
    for (let i = 0; i < clicks; i++) {
      noise(S, out, t + Math.random() * d, { type: 'highpass', f: 3000 + Math.random() * 4000, q: .7, a: .0003, tau: .0015, peak: v * (.1 + Math.random() * .2) })
    }
    const pops = Math.min(4, Math.floor(d * .8))
    for (let i = 0; i < pops; i++) noise(S, out, t + Math.random() * d, { type: 'lowpass', f: 900, q: 1, a: .0005, tau: .006, peak: v * .35 })
  }) },
  /** Slit log drum: a sine and a 2.3× partial, both gone in ~200 ms, a woody knock on the attack. */
  logdrum: { rev: 0.2, level: 1.5, play: ownedNote((S, out, t, d, f, v, p) => {
    partial(S, out, t, f, { a: .001, tau: .07, peak: v * .5, bend: 1.03, bendTau: .01 })
    partial(S, out, t, f * 2.3, { a: .001, tau: .04, peak: v * .2 * p.bright })
    noise(S, out, t, { f: Math.min(f * 8, 5000), q: 2, a: .0005, tau: .004, peak: v * .25 * p.bright })
  }) },
  /** Talking drum: a membrane bent down onto each note, held while squeezed; it follows a `~` slide, so a call bends. */
  talkingdrum: { rev: 0.2, level: 1, play: ownedNote((S, out, t, d, f, v, p) => {
    const g = G(S); g.connect(out)
    const end = perc(g.gain, t, { a: .002, tau: .25, peak: v * .6, damp: t + d + .04, dampTau: .05 })
    const o = O(S, 'sine', f, t, end, p)
    if (!p.from) {
      o.frequency.setValueAtTime(f * 1.12, t)
      o.frequency.exponentialRampToValueAtTime(f, t + .04)
    }
    o.connect(g)
    const skin = G(S); perc(skin.gain, t, { a: .002, tau: .06, peak: v * .15 })
    O(S, 'sine', f, t, end, p, 1.5).connect(skin).connect(out)
    noise(S, out, t, { type: 'lowpass', f: 400, q: .8, tau: .012, peak: v * .35 })
    noise(S, out, t, { f: 2500, q: 1, tau: .004, peak: v * .1 * p.bright })
  }) },
  /** Drone: three detuned saws through a low-pass drifting on a slow (0.05–0.2 Hz) LFO; slow in, slow out. */
  drone: { rev: 0.45, level: 1, play: ownedNote((S, out, t, d, f, v, p) => {
    const amp = G(S); const lp = F(S, 'lowpass', Math.max(f * 3, 220) * p.bright, 1.2)
    lp.connect(amp).connect(out)
    const end = adsr(amp.gain, t, d, { a: p.att || Math.min(1.5, d * .3), dc: .5, s: 1, r: p.rel || 1.2, peak: v * .18 })
    for (const cents of DRONE_CENTS) O(S, 'sawtooth', f, t, end, p, 1, cents).connect(lp)
    const lfo = O(S, 'sine', .05 + Math.random() * .15, t, end); const depth = G(S, Math.max(f * 1.6, 120) * p.bright)
    lfo.connect(depth).connect(lp.frequency)
  }) },
}
Object.assign(INST, WORLD)

const CASTANET_CLICKS = [0, .004, .009]
const CASTANET_ROLL = [0, .019, .038, .058]
const SLEIGH_PARTIALS = [2637, 3171, 3952, 4682, 5531]
const SLEIGH_SHAKES: [number, number][] = [[0, 1], [.018, .7], [.036, .85], [.056, .6]]
const ANVIL_PARTIALS: [number, number, number][] = [[1, .22, .5], [2.76, .14, .3], [5.4, .08, .2], [8.9, .05, .12]]

const WORLD_DRUMS: Record<string, Drum> = {
  /** Two or three wooden clicks 4–9 ms apart; `X` a four-click roll over ~60 ms. */
  castanet: { rev: 0.2, level: 2.2, hit: ownedHit((S, out, t, v) => {
    const clicks = v > .95 ? CASTANET_ROLL : v < .6 ? CASTANET_CLICKS.slice(0, 2) : CASTANET_CLICKS
    // a high-pass keeps the clicks' sharp onsets out of the sub (#1535: they measured −29.5 dB below 30 Hz)
    const hp = F(S, 'highpass', 500, .7); hp.connect(out)
    for (let i = 0; i < clicks.length; i++) {
      const at = t + clicks[i], k = i ? .75 : 1
      noise(S, hp, at, { f: 4000, q: 3, a: .0005, tau: .0025, peak: v * .6 * k })
      partial(S, hp, at, 2100, { a: .0005, tau: .008, peak: v * .25 * k })
    }
  }) },
  /** Brushes: `x` a swish, `X` a brushed tap on the snare, `o` a stir. */
  brush: { rev: 0.2, level: 0.9, hit: ownedHit((S, out, t, v) => {
    if (v > .95) {
      noise(S, out, t, { f: 3200, q: .7, a: .001, tau: .025, peak: v * .5 })
      partial(S, out, t, 190, { a: .001, tau: .05, peak: v * .2 })
      return
    }
    const stir = v < .6
    const bp = F(S, 'bandpass', stir ? 2200 : 4500, stir ? 1.2 : .6); const hp = F(S, 'highpass', 2000, .5); const g = G(S)
    bp.connect(hp).connect(g).connect(out)
    const a = stir ? .12 : .06, tau = stir ? .08 : .05
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(v * (stir ? .6 : .45), t + a)
    g.gain.setTargetAtTime(0, t + a, tau)
    if (stir) {
      bp.frequency.setValueAtTime(2200, t)
      bp.frequency.linearRampToValueAtTime(4200, t + .18)
      bp.frequency.linearRampToValueAtTime(2600, t + .35)
    }
    noiseSrc(S, t, t + a + tau * 7).connect(bp)
  }) },
  /** A shaken cluster of inharmonic squares and noise: four tiny hits over ~60 ms, ringing ~0.3 s. */
  sleighbells: { rev: 0.3, level: 0.75, hit: ownedHit((S, out, t, v) => {
    const hp = F(S, 'highpass', 4000, .7)
    const end = t + .056 + .07 * 7
    const metalSum = G(S, .12); metalSum.connect(hp)
    for (const f of SLEIGH_PARTIALS) O(S, 'square', f, t, end).connect(metalSum)
    const nhp = F(S, 'highpass', 6000, .7); const ng = G(S, .5)
    noiseSrc(S, t, end).connect(nhp).connect(ng).connect(hp)
    for (let i = 0; i < SLEIGH_SHAKES.length; i++) {
      const [at, k] = SLEIGH_SHAKES[i]
      const g = G(S); hp.connect(g).connect(out)
      perc(g.gain, t + at, { a: .002, tau: i === SLEIGH_SHAKES.length - 1 ? .07 : .02, peak: v * .5 * k })
    }
  }) },
  /** Anvil: inharmonic partials over ~1.1 kHz under a hard hammer transient; `X` rings brighter. */
  anvil: { rev: 0.3, level: 0.53, hit: ownedHit((S, out, t, v) => {
    const top = v > .95 ? 1.4 : 1
    for (let i = 0; i < ANVIL_PARTIALS.length; i++) {
      const [ratio, tau, peak] = ANVIL_PARTIALS[i]
      partial(S, out, t, 1100 * ratio, { a: .0008, tau, peak: v * peak * (i ? top : 1) })
    }
    noise(S, out, t, { type: 'highpass', f: 2500, q: .5, a: .0005, tau: .005, peak: v * .5 })
    partial(S, out, t, 220, { type: 'triangle', a: .0005, tau: .012, peak: v * .3 })
  }) },
  syntomlo: { rev: 0.15, level: 1.3, hit: ownedHit((S, out, t, v) => { synTom(S, out, t, v, 98) }) },
  syntommid: { rev: 0.15, level: 1.3, hit: ownedHit((S, out, t, v) => { synTom(S, out, t, v, 140) }) },
  syntomhi: { rev: 0.15, level: 1.3, hit: ownedHit((S, out, t, v) => { synTom(S, out, t, v, 196) }) },
  /** A record scratched: a saw and band-passed noise pushed up in pitch and pulled back in ~150 ms; `o` a push only, `X` two quick strokes. */
  scratch: { rev: 0.1, level: 1.8, hit: ownedHit((S, out, t, v) => {
    if (v > .95) {
      scratchStroke(S, out, t, v, true, .07)
      scratchStroke(S, out, t + .075, v, true, .07)
    } else scratchStroke(S, out, t, v, v >= .6, .15)
  }) },
  /** A shouted syllable: a saw and breath through two formants, the pitch falling; `o` "ho", `x` "hey", `X` a louder, brighter "HEY". */
  shout: { rev: 0.25, level: 2, hit: ownedHit((S, out, t, v) => {
    const ho = v < .6, loud = v > .95
    const f0 = (ho ? 165 : 185) * (loud ? 1.12 : 1) * (.97 + Math.random() * .06)
    const len = ho ? .17 : .14
    const g = G(S); g.connect(out)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(v * .5, t + .025)
    g.gain.setValueAtTime(v * .5, t + len * .6)
    g.gain.linearRampToValueAtTime(0, t + len)
    const voice = O(S, 'sawtooth', f0, t, t + len + .01)
    voice.frequency.linearRampToValueAtTime(f0 * .85, t + len)
    const breath = G(S, .25); noiseSrc(S, t, t + len + .01).connect(breath)
    for (const [f, k] of ho ? SHOUT_HO : SHOUT_HEY) {
      const bp = F(S, 'bandpass', f * (loud ? 1.08 : 1), 6); const fg = G(S, k)
      voice.connect(bp); breath.connect(bp); bp.connect(fg).connect(g)
    }
    noise(S, out, t, { type: 'highpass', f: 1800, q: .6, a: .004, tau: .02, peak: v * (loud ? .35 : .2) })
  }) },
  /** A foot on a wooden deck: a low thud bending onto 95 Hz and a board knock. */
  stomp: { rev: 0.2, level: 1, hit: ownedHit((S, out, t, v) => {
    partial(S, out, t, 95, { a: .002, tau: .035, peak: v * .9, bend: 1.4, bendTau: .02 })
    noise(S, out, t, { type: 'lowpass', f: 300, q: .7, a: .001, tau: .02, peak: v * .4 })
    noise(S, out, t, { f: 1100, q: 2.5, a: .0005, tau: .008, peak: v * .3 })
    partial(S, out, t, 330, { type: 'triangle', a: .0005, tau: .015, peak: v * .2 })
  }) },
  /** A cave drip: a sine blip rising an octave in 20 ms (`o` lower, `X` higher), its tail left to the room. */
  drip: { rev: 0.7, level: 1.5, hit: ownedHit((S, out, t, v) => {
    const f = (v > .95 ? 1500 : v < .6 ? 800 : 1100) * (.9 + Math.random() * .2)
    const g = G(S); g.connect(out)
    const end = perc(g.gain, t, { a: .001, tau: .025, peak: v * .5 })
    const o = O(S, 'sine', f, t, end)
    o.frequency.exponentialRampToValueAtTime(f * 2, t + .02)
    o.connect(g)
  }) },
  /**
   * Whip: a ~3 ms high-passed crack, then noise swept down from ~8 kHz to a quarter of that in a short tail
   * (~80 ms in all). `o` a flick with no crack, `X` a full crack with a little more tail.
   */
  whip: { rev: 0.25, level: 1.8, hit: ownedHit((S, out, t, v) => {
    const flick = v < .6, full = v > .95
    const hp = F(S, 'highpass', 1200, .7); hp.connect(out)
    if (!flick) noise(S, hp, t, { type: 'highpass', f: 3500, q: .7, a: .0003, tau: full ? .0018 : .0012, peak: v * .8 })
    const top = flick ? 5000 : 8000
    const bp = F(S, 'bandpass', top, 1.4); const g = G(S)
    bp.connect(g).connect(hp)
    bp.frequency.setValueAtTime(top, t)
    bp.frequency.exponentialRampToValueAtTime(top * .25, t + .05)
    const end = perc(g.gain, t, { a: .001, tau: full ? .015 : flick ? .008 : .011, peak: v * (flick ? .6 : 1.1) })
    noiseSrc(S, t, end).connect(bp)
  }) },
  /** Lub-dub: two soft low thumps (64 Hz, then 54 Hz 120 ms later), each with its octave so a small speaker hears it. */
  heartbeat: { rev: 0.1, level: 1, hit: ownedHit((S, out, t, v) => {
    partial(S, out, t, 64, { a: .015, tau: .045, peak: v * .8, bend: 1.3, bendTau: .015 })
    partial(S, out, t, 128, { a: .006, tau: .025, peak: v * .25 })
    partial(S, out, t + .12, 54, { a: .015, tau: .05, peak: v * .6, bend: 1.25, bendTau: .015 })
    partial(S, out, t + .12, 108, { a: .006, tau: .03, peak: v * .18 })
  }) },
}
/** Formants (Hz, gain) of a shouted "hey" and "ho". */
const SHOUT_HEY: [number, number][] = [[600, 1], [1900, .6]]
const SHOUT_HO: [number, number][] = [[480, 1], [850, .7]]
/** One scratch stroke: pitch and band pushed up over the stroke (or its first 45 % when it comes `back`). */
function scratchStroke(S: SynthCore, out: AudioNode, t: number, v: number, back: boolean, len: number) {
  const g = G(S); const bp = F(S, 'bandpass', 600, 1.2)
  bp.connect(g).connect(out)
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(v * .5, t + .008)
  g.gain.setValueAtTime(v * .5, t + len * .8)
  g.gain.linearRampToValueAtTime(0, t + len)
  const top = back ? t + len * .45 : t + len
  const o = O(S, 'sawtooth', 160, t, t + len + .01)
  o.frequency.exponentialRampToValueAtTime(900, top)
  bp.frequency.setValueAtTime(600, t)
  bp.frequency.exponentialRampToValueAtTime(2600, top)
  if (back) {
    o.frequency.exponentialRampToValueAtTime(140, t + len)
    bp.frequency.exponentialRampToValueAtTime(500, t + len)
  }
  const og = G(S, .5); o.connect(og).connect(bp)
  noiseSrc(S, t, t + len + .01).connect(bp)
}
/** Simmons-style tom: a triangle diving an octave onto `f` over ~150 ms, a noise burst and a touch of ring. */
function synTom(S: SynthCore, out: AudioNode, t: number, v: number, f: number) {
  const g = G(S); g.connect(out)
  const end = perc(g.gain, t, { a: .002, tau: .14, peak: v * .8 })
  const o = O(S, 'triangle', f * 2, t, end)
  o.frequency.exponentialRampToValueAtTime(f, t + .15)
  o.connect(g)
  noise(S, out, t, { f: f * 6, q: .8, tau: .02, peak: v * .25 })
  partial(S, out, t, f * 1.5, { a: .002, tau: .25, peak: v * .06 })
}
Object.assign(DRUM, WORLD_DRUMS)

export const MELODIC_INSTRUMENTS = Object.keys(INST)
export const DRUM_INSTRUMENTS = Object.keys(DRUM)
export const ARCADE_INSTRUMENTS = [...Object.keys(ARCADE), ...Object.keys(ARCADE_DRUMS)]
/** The instruments the world sound table asked for (#1435): pure Web Audio, every note's nodes freed when it ends. */
export const WORLD_INSTRUMENTS = [...Object.keys(WORLD), ...Object.keys(WORLD_DRUMS)]

/* ------------------------------------------------------- SFX toolbox (arcade/) */
const SFX_NOTE: NoteOpts = { bright: 1, att: null, rel: null, glide: 0.07, from: null, fallAt: 0, fallTo: FALL_TO, mute: false, scoop: false }

/** A muted (`'`) note is cut to this, played darker, over a thud. */
const MUTE_S = 0.11
const muteThud = ownedHit((S, out, t, v) => { noise(S, out, t, { type: 'lowpass', f: 260, q: .8, a: .001, tau: .018, peak: v * .3 }) })
/** Whether voice `vi` throws any note into its echo (`>`). */
function throwsIn(song: CompiledSong, vi: number) {
  for (const tl of [song.intro, song.loop, song.boss, song.sting]) {
    for (const e of tl.events) if (e.v === vi && e.a && e.a & ARTICULATION.throw) return true
  }
  return false
}

/** The building blocks the arcade SFX recipes (`audio/arcade/recipes.ts`) bake one-shots from. */
export const toolbox = { G, F, O, perc, partial, noise, noiseSrc }

/** One note of a score instrument at its score level: `bright` scales its filters like the score's `bright=`. */
export function playInstrument(S: SynthCore, out: AudioNode, inst: string, t: number, d: number, midi: number, vel: number, bright = 1) {
  const def = INST[inst]
  const level = G(S, def.level)
  level.connect(out)
  SFX_NOTE.bright = bright
  def.play(S, level, t, d, mtof(midi), vel, SFX_NOTE)
}

/** One hit of a score drum at its score level. */
export function hitDrum(S: SynthCore, out: AudioNode, drum: string, t: number, vel: number) {
  const def = DRUM[drum]
  const level = G(S, def.level)
  level.connect(out)
  def.hit(S, level, t, vel)
}

/* ----------------------------------------------------------------- engine */
export function makeIR(ctx: Ctx, seconds: number, decayPow: number) {
  const sr = ctx.sampleRate, len = Math.floor(sr * seconds)
  const buf = ctx.createBuffer(2, len, sr)
  const pre = Math.floor(sr * 0.012)
  for (let ch = 0; ch < 2; ch++) {
    const y = buf.getChannelData(ch)
    let lp = 0
    for (let i = pre; i < len; i++) {
      const x = (i - pre) / (len - pre)
      const a = 0.9 - 0.75 * x // darker as it decays
      lp += a * ((Math.random() * 2 - 1) - lp)
      y[i] = lp * Math.pow(1 - x, decayPow)
    }
    // a few early reflections
    for (const [ms, amp] of [[11, .6], [19, .4], [27, .32], [37, .22], [53, .15]]) {
      const k = Math.floor(sr * (ms + ch * 2.3) / 1000)
      if (k < len) y[k] += amp * (Math.random() < .5 ? -1 : 1)
    }
  }
  return buf
}

export function createCore(ctx: Ctx): SynthCore {
  const nlen = ctx.sampleRate * 3
  const noiseBuf = ctx.createBuffer(1, nlen, ctx.sampleRate)
  const nd = noiseBuf.getChannelData(0)
  for (let i = 0; i < nlen; i++) nd[i] = Math.random() * 2 - 1
  return { ctx, nyq: ctx.sampleRate / 2, noise: noiseBuf, waves: {}, ks: {}, curves: {} }
}

/**
 * 'jukebox': the original bus, mastered hot (≈ −9.5 LUFS) for a standalone player; parity renders use it.
 * 'game': music under the SFX: a 30 Hz high-pass, the same EQ and glue compressor, then a lower limiter and output so
 * a score lands at the sound bible's −18…−16 LUFS through the game's music channel, peaks well under the master limiter.
 */
export type Voicing = 'jukebox' | 'game'

const GAME_VOICING = {
  highPassHz: 32,
  /** Limiter threshold (dBFS) of the music bus; DynamicsCompressor adds its own make-up gain, which `out` absorbs. */
  limiterDb: -6,
  out: 0.53,
}

export interface Session {
  /** `section` (the one `ev` belongs to) re-times the voice's echo to its tempo; without it the echo keeps its time. */
  play(ev: ScoreEvent, t: number, section?: Section): void
  /** Layers for `intensity` from time `t` (a beat line): each voice's ramp ends there, the low-pass starts opening there. */
  setIntensity(intensity: number, t: number): void
  stop(fade?: number): void
}

export interface Synth {
  S: SynthCore
  out: GainNode
  /** Builds the song's plucked-string buffers ahead of time, a few per idle slice; returns a cancel. */
  warm(song: CompiledSong, budgetMs?: number): () => void
  /** `intensity` (default: every layer) is where its layers start. */
  session(song: CompiledSong, intensity?: number): Session
  /** Long-lived nodes: the bus chain plus each session's channels (notes' own nodes end by themselves). */
  nodeCount(): number
  dispose(): void
}

export function createSynth(S: SynthCore, dest: AudioNode, { voicing = 'jukebox', raw = false }: { voicing?: Voicing; raw?: boolean } = {}): Synth {
  const { ctx } = S
  const game = voicing === 'game'
  const master = G(S, 0.72)
  const lowShelf = F(S, 'lowshelf', 180, .7, 2)
  const highShelf = F(S, 'highshelf', 7500, .7, -2.5)
  const comp = ctx.createDynamicsCompressor()
  comp.threshold.value = -15; comp.knee.value = 10; comp.ratio.value = 3.2; comp.attack.value = 0.006; comp.release.value = 0.22
  const out = G(S, game ? GAME_VOICING.out : 1)
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = game ? GAME_VOICING.limiterDb : -3; limiter.knee.value = 0; limiter.ratio.value = 20
  limiter.attack.value = 0.001; limiter.release.value = 0.1
  const chain: AudioNode[] = [master, lowShelf, highShelf, comp, limiter, out]
  if (raw) {
    // measurement chain: rough K-weighting, no compression
    const hp = F(S, 'highpass', 60, .7), hs = F(S, 'highshelf', 1500, .7, 4)
    chain.push(hp, hs)
    master.connect(hp).connect(hs).connect(out).connect(dest)
  } else if (game) {
    // "nothing below 30 Hz": 24 dB/oct under the bass's lowest notes (E1 = 41 Hz)
    const hp1 = F(S, 'highpass', GAME_VOICING.highPassHz, .7), hp2 = F(S, 'highpass', GAME_VOICING.highPassHz, .7)
    chain.push(hp1, hp2)
    master.connect(hp1).connect(hp2).connect(lowShelf).connect(highShelf).connect(comp).connect(limiter).connect(out).connect(dest)
  } else master.connect(lowShelf).connect(highShelf).connect(comp).connect(limiter).connect(out).connect(dest)

  const verb = ctx.createConvolver()
  verb.buffer = makeIR(ctx, 2.8, 3.4)
  const verbIn = F(S, 'highpass', 220, .6)
  const verbRet = G(S, 0.9)
  verbIn.connect(verb).connect(verbRet).connect(master)
  chain.push(verb, verbIn, verbRet)

  const sessions = new Map<GainNode, { sendBus: GainNode; nodes: number; inserts: AudioNode[] }>()
  const timers = new Set<ReturnType<typeof setTimeout>>()
  const later = (fn: () => void, ms: number) => {
    const id = setTimeout(() => { timers.delete(id); fn() }, ms)
    timers.add(id)
  }

  return {
    S,
    out,
    warm(song, budgetMs = 12) {
      const todo: [number, PluckCfg][] = []
      song.voices.forEach((v: Voice, vi: number) => {
        const cfg = PLUCK[v.inst]
        if (!cfg) return
        const seen = new Set<number>()
        for (const tl of [song.intro, song.loop]) for (const e of tl.events) if (e.v === vi && e.m) for (const m of e.m) {
          if (seen.has(m)) continue
          seen.add(m)
          todo.push([mtof(m), cfg])
          if (v.inst === 'harpsichord') todo.push([mtof(m) * 2, cfg])
        }
      })
      let i = 0
      let cancelled = false
      const step = () => {
        if (cancelled) return
        const t0 = performance.now()
        while (i < todo.length && performance.now() - t0 < budgetMs) { ks(S, todo[i][0], todo[i][1]); i++ }
        if (i < todo.length) later(step, 15)
      }
      step()
      return () => { cancelled = true }
    },
    // a session bus lets "stop" silence everything already scheduled
    session(song, intensity = MAX_INTENSITY) {
      if (Object.keys(S.ks).length > 160) S.ks = {}
      const bus = G(S, 1)
      const lift = song.voices.some((v) => v.layer) ? F(S, 'lowpass', liftHz(intensity), LIFT.q) : null
      if (lift) bus.connect(lift).connect(master)
      else bus.connect(master)
      const sendBus = G(S, 1); sendBus.connect(verbIn)
      verbRet.gain.setValueAtTime(0.25 + 1.6 * (song.reverb != null ? song.reverb : 0.3), ctx.currentTime)
      const inserts: AudioNode[] = []
      // the slowest step of any section this session may play (a boss or sting can change tempo): the echo's longest time
      let slowest = song.tempo * song.steps
      for (const tl of [song.intro, song.loop, song.boss, song.sting]) for (const s of tl.sections) slowest = Math.min(slowest, s.tempo * s.steps)
      const ch = song.voices.map((v, vi) => {
        const def = v.drum ? DRUM[v.inst] : INST[v.inst]
        const full = v.vol * def.level
        const level = G(S, layerSounds(v.layer, intensity) ? full : 0)
        const pan = game ? upmixPanner(ctx, v.pan) : ctx.createStereoPanner()
        pan.pan.value = v.pan
        level.connect(pan).connect(bus)
        const send = G(S, v.rev != null ? v.rev : def.rev)
        level.connect(send).connect(sendBus)
        // the channel's inserts, in order: the instrument's own, then the voice's `crush=`, `trem=` and `spring=`
        const fx: Insert[] = []
        const own = !v.drum && (def as Instrument).insert?.(S, v.bright)
        if (own) fx.push(own)
        if (v.crush) fx.push(crusher(S, v.crush))
        if (v.trem) fx.push(tremolo(S, v.trem, v.tremDepth ?? 0.4))
        if (v.spring) fx.push(springTank(S, v.spring))
        const echoS = echoSeconds(v, song)
        const delay = v.echo || throwsIn(song, vi) ? echo(S, echoS, echoSeconds(v, { tempo: slowest, steps: 1 }), v.fb ?? 0.45, v.echo ?? 0) : null
        // the echo taps the channel before its level gain, which its return goes into (so the layers fade it too)
        if (delay && !fx.length) fx.push(passThrough(S))
        let input: AudioNode = level
        for (let i = fx.length - 1; i >= 0; i--) {
          fx[i].output.connect(input)
          input = fx[i].input
          inserts.push(...fx[i].nodes)
        }
        if (delay) {
          fx[fx.length - 1].output.connect(delay.send)
          delay.output.connect(level)
          inserts.push(...delay.nodes)
        }
        return { v, def, input, level: level.gain, full, echoSend: delay ? delay.send.gain : null, echoTime: delay ? delay.delay.delayTime : null, echoS }
      })
      if (lift) inserts.push(lift)
      sessions.set(bus, { sendBus, nodes: 2 + 4 * ch.length + inserts.length, inserts })
      const p: NoteOpts = { bright: 1, att: null, rel: null, glide: 0.07, from: null, fallAt: 0, fallTo: FALL_TO, mute: false, scoop: false }
      return {
        play(ev, t, section) {
          const c = ch[ev.v]
          if (!c) return
          try {
            if (c.echoTime && section) {
              const s = echoSeconds(c.v, section)
              if (s !== c.echoS) {
                c.echoTime.setTargetAtTime(s, t, ECHO_RETIME_TAU_S)
                c.echoS = s
              }
            }
            if (c.v.drum) { (c.def as Drum).hit(S, c.input, t, ev.vel); return }
            const m = ev.m as number[]
            const n = m.length, vs = ev.vel / Math.sqrt(n), art = ev.a || 0
            let d = ev.d
            p.bright = c.v.bright; p.att = c.v.att; p.rel = c.v.rel; p.glide = c.v.glide
            p.mute = (art & ARTICULATION.mute) !== 0
            if (p.mute) {
              d = Math.min(d, MUTE_S)
              p.bright *= 0.5
              muteThud(S, c.input, t, vs)
            }
            // a tape stop or wind-down (`windDown.ts`): the note at the tape's speed, bending with it to its end
            const w = ev.w
            const k = w ? w[0] : 1
            if (w) p.bright *= k
            p.fallTo = w ? w[1] / w[0] : FALL_TO
            if (art & ARTICULATION.throw && c.echoSend) {
              c.echoSend.cancelScheduledValues(t)
              c.echoSend.setValueAtTime(1, t)
              c.echoSend.setValueAtTime(c.v.echo ?? 0, t + d)
            }
            const scoop = (art & ARTICULATION.scoop) !== 0
            p.scoop = scoop
            if (scoop) p.glide = SCOOP_S
            p.fallAt = w ? t : art & ARTICULATION.fall ? t + fallStart(d, scoop || ev.g != null ? p.glide : 0) : 0
            for (let i = 0; i < n; i++) {
              const f = mtof(m[i]) * k
              p.from = scoop ? f * SCOOP_FROM : ev.g != null && i === n - 1 ? mtof(ev.g) * k : null
              ;(c.def as Instrument).play(S, c.input, t, d, f, vs, p)
            }
          } catch {
            /* keep the music going if one note fails */
          }
        },
        setIntensity(n, t) {
          const from = Math.max(ctx.currentTime, t - LAYER_RAMP_S)
          for (const c of ch) {
            c.level.cancelScheduledValues(from)
            c.level.setTargetAtTime(layerSounds(c.v.layer, n) ? c.full : 0, from, LAYER_RAMP_S / 4)
          }
          if (!lift) return
          const at = Math.max(ctx.currentTime, t)
          lift.frequency.cancelScheduledValues(at)
          lift.frequency.setTargetAtTime(liftHz(n), at, LIFT.timeConstantS)
        },
        stop(fade = 0.06) {
          const now = ctx.currentTime
          bus.gain.cancelScheduledValues(now); bus.gain.setTargetAtTime(0, now, fade)
          sendBus.gain.cancelScheduledValues(now); sendBus.gain.setTargetAtTime(0, now, fade)
          later(() => {
            bus.disconnect(); sendBus.disconnect(); sessions.delete(bus)
            stopSources(inserts)
            for (const n of inserts) n.disconnect()
          }, 1500)
        },
      }
    },
    nodeCount() {
      let n = chain.length
      for (const s of sessions.values()) n += s.nodes
      return n
    },
    dispose() {
      for (const id of timers) clearTimeout(id)
      timers.clear()
      for (const [bus, s] of sessions) {
        bus.disconnect(); s.sendBus.disconnect()
        stopSources(s.inserts)
        for (const n of s.inserts) n.disconnect()
      }
      sessions.clear()
      for (const n of chain) n.disconnect()
    },
  }
}

/** Renders a compiled song offline, scheduling in small chunks like the live player (the original's `renderOffline`). */
export async function renderOffline(
  song: CompiledSong,
  seconds: number,
  sampleRate = 44100,
  opts: { raw?: boolean; chunk?: number; voicing?: Voicing } = {},
): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate)
  const syn = createSynth(createCore(ctx), ctx.destination, opts)
  const sess = syn.session(song)
  const all: [ScoreEvent, number, Section][] = song.intro.events.map((e) => [e, e.t + 0.05, song.intro.sections[e.s]])
  let off = song.intro.dur
  while (song.loop.dur > 0 && off < seconds) {
    for (const e of song.loop.events) all.push([e, e.t + off + 0.05, song.loop.sections[e.s]])
    off += song.loop.dur
  }
  all.sort((a, b) => a[1] - b[1])
  const chunk = opts.chunk || 0.25
  let idx = 0
  const feed = (until: number) => {
    while (idx < all.length && all[idx][1] < until) {
      if (all[idx][1] < seconds) sess.play(all[idx][0], all[idx][1], all[idx][2])
      idx++
    }
  }
  feed(chunk * 2)
  for (let t = chunk; t < seconds - chunk; t += chunk) {
    const tt = t
    ctx.suspend(tt).then(() => { feed(tt + chunk * 2); ctx.resume() })
  }
  return ctx.startRendering()
}
