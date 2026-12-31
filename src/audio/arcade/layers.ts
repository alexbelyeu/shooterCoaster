/** The shapes the guns, hit ticks and kill bodies are built from, each world colouring them its own way. */
import { toolbox, type SynthCore } from '../scrim/synth'

const { G, F, O, perc, partial, noise, noiseSrc } = toolbox

/** One layer of a dry one-shot; `k` scales its pitch. */
export type Layer = (S: SynthCore, out: AudioNode, t: number, k: number) => void
export type Voice = readonly Layer[]

/** `bend`: it starts at `f * bend` and settles on `f`. */
export const tone = (type: OscillatorType, f: number, a: number, tau: number, peak: number, bend?: number, bendTau?: number, at = 0): Layer =>
  (S, out, t, k) => void partial(S, out, t + at, f * k, { type, a, tau, peak, bend, bendTau })
export const hiss = (type: BiquadFilterType, f: number, q: number, a: number, tau: number, peak: number, at = 0): Layer =>
  (S, out, t, k) => noise(S, out, t + at, { type, f: f * k, q, a, tau, peak })
export const layers = (n: number, layer: (i: number) => Layer): Voice => Array.from({ length: n }, (_, i) => layer(i))
export const strike = (voice: Voice, S: SynthCore, out: AudioNode, t: number, k = 1) => voice.forEach((layer) => layer(S, out, t, k))

export function zap(S: SynthCore, out: AudioNode, t: number, type: OscillatorType, fromHz: number, toHz: number, sweepS: number, tau: number, peak: number) {
  const g = G(S)
  const lp = F(S, 'lowpass', 6000, 0.8)
  lp.connect(g).connect(out)
  const end = perc(g.gain, t, { a: 0.001, tau, peak })
  const o = O(S, type, fromHz, t, end)
  o.frequency.setValueAtTime(fromHz, t)
  o.frequency.exponentialRampToValueAtTime(toHz, t + sweepS)
  lp.frequency.setValueAtTime(7000, t)
  lp.frequency.exponentialRampToValueAtTime(900, t + sweepS * 1.2)
  o.connect(lp)
}

/** Noise through a band-pass gliding `fromHz` to `toHz` over `s`. */
export function sweep(S: SynthCore, out: AudioNode, t: number, s: number, fromHz: number, toHz: number, q: number, peak: number) {
  const src = noiseSrc(S, t, t + s + 0.1)
  const bp = F(S, 'bandpass', fromHz, q)
  bp.frequency.setValueAtTime(fromHz, t)
  bp.frequency.exponentialRampToValueAtTime(toHz, t + s)
  const g = G(S)
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(peak, t + Math.min(0.05, s / 4))
  g.gain.setValueAtTime(peak, t + s - 0.04)
  g.gain.linearRampToValueAtTime(0, t + s + 0.04)
  src.connect(bp).connect(g).connect(out)
}

/** A falling zap, the other shape a gun is built from. */
export const fall = (type: OscillatorType, from: number, to: number, sweepS: number, tau: number, peak: number): Layer =>
  (S, out, t, k) => zap(S, out, t, type, from * k, to * k, sweepS, tau, peak)

// The prize guns' (#2426): every tail here is silent within 150 ms.
/** A punch dropping onto `f`. */
export const thump = (f: number): Layer => tone('sine', f, 0.001, 0.02, 0.9, 3, 0.01)
/** Struck: a steady note dying away. */
export const ring = (type: OscillatorType, f: number, peak = 0.4, at = 0): Layer => tone(type, f, 0.0005, 0.016, peak, 0, 0, at)
/** A chirp, a whistle or a growl: from `f * bend` to `f`. */
export const glide = (type: OscillatorType, f: number, bend: number, peak: number, at = 0): Layer => tone(type, f, 0.002, 0.016, peak, bend, 0.02, at)
/** A breath of noise swelling over `a`. */
export const puff = (type: BiquadFilterType, f: number, a: number, peak: number): Layer => hiss(type, f, 0.7, a, 0.018, peak)
/** `n` ticks trailing the shot: a rattle, paper, embers, sparks. */
export const flecks = (type: BiquadFilterType, f: number, n: number): Voice => layers(n, (i) => hiss(type, f * (1 + 0.2 * (i % 2)), 2, 0.0005, 0.005, 0.8 - 0.15 * i, 0.015 * (i + 1)))
