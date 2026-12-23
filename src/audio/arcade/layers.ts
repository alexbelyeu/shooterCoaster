/** The shapes the guns, hit ticks and kill bodies are built from, each world colouring them its own way. */
import { toolbox, type SynthCore } from '../scrim/synth'

const { partial, noise } = toolbox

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
