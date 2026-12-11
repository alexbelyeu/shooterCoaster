/**
 * Each world's ambience (#1446), drawn from noise and the synth's own helpers: the bed, one loop of `AMBIENCE_LOOP_S`
 * the bake folds over its start through an equal-power crossfade, and `AMBIENCE_DETAILS` one-shots the engine places
 * around the rider at the levels and on the schedule of its `spec`. Briefs: SOUND-BIBLE.md "World briefs".
 * The drawings themselves are each world's (`biomes/<biome>/ambience.ts`, on `World.ambience`), so they ship in its chunk;
 * this module holds the kit they draw with and the recipes that bake them.
 */
import { AMBIENCE_DETAILS, AMBIENCE_LOOP_S, AMBIENCE_XFADE_S, type AmbienceSpec } from '../ambience'
import { hitDrum, playInstrument, toolbox, type SynthCore } from '../scrim/synth'
import type { Recipe } from './recipes'

const { G, F, O, perc, partial, noise, noiseSrc } = toolbox

export type AmbienceDraw = (S: SynthCore, out: AudioNode, t0: number, t1: number) => void
/** A world's bed, its `AMBIENCE_DETAILS` details, and their levels and schedule. */
export interface WorldAmbience {
  spec: AmbienceSpec
  bed: AmbienceDraw
  details: readonly AmbienceDraw[]
}

// eslint-disable-next-line sc/no-math-random -- the bake seeds Math.random while a recipe runs (bake.ts `seeded`)
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo)

/** Random linear ramps on `param` between `lo` and `hi`, a new target every `minS`–`maxS`, from `t0` to `t1`. */
function drift(param: AudioParam, t0: number, t1: number, lo: number, hi: number, minS: number, maxS: number) {
  param.setValueAtTime(rand(lo, hi), t0)
  for (let t = t0 + rand(minS, maxS); t < t1; t += rand(minS, maxS)) param.linearRampToValueAtTime(rand(lo, hi), t)
}

/** Noise through one filter into a gain, the bed's building block; the rate keeps layers off the 3 s noise buffer's period. */
function band(S: SynthCore, out: AudioNode, t0: number, t1: number, type: BiquadFilterType, f: number, q: number, level = 0, rate = 1) {
  const src = noiseSrc(S, t0, t1)
  src.playbackRate.value = rate
  const filter = F(S, type, f, q)
  const gain = G(S, level)
  src.connect(filter).connect(gain).connect(out)
  return { filter, gain }
}

/** Reroutes `from` into `to` through a gain pulsing between 0 and 1 at `hz` (a cicada's or a rattle's buzz). */
function pulsed(S: SynthCore, from: AudioNode, to: AudioNode, type: OscillatorType, hz: number, t0: number, t1: number) {
  const gate = G(S, 0.5)
  from.disconnect()
  from.connect(gate).connect(to)
  O(S, type, hz, t0, t1).connect(G(S, 0.5)).connect(gate.gain)
}

/** Voices babbling: noise through the vowel formants, each band's level flickering at syllable rate. */
function babble(S: SynthCore, out: AudioNode, t0: number, t1: number, level: number, syllableS: number) {
  ;[[320, 3], [750, 4], [1250, 5], [2500, 6]].forEach(([f, q], i) => {
    const { gain } = band(S, out, t0, t1, 'bandpass', f, q, 0, 1 + i * 0.013)
    drift(gain.gain, t0, t1, 0, level / (1 + i * 0.4), syllableS * 0.5, syllableS * 1.5)
  })
}

/** Wood or rope under strain: a run of ticks speeding up, banded at `f`. */
function creak(S: SynthCore, out: AudioNode, t: number, d: number, f: number, peak: number) {
  for (let at = t, gap = 0.035; at < t + d; at += gap, gap = Math.max(0.006, gap * rand(0.86, 0.97))) {
    noise(S, out, at, { type: 'bandpass', f: f * rand(0.9, 1.1), q: 6, a: 0.0005, tau: 0.004, peak: peak * rand(0.6, 1) })
  }
}

/** A gull's cry: a reedy saw falling from `from` to `to` Hz. */
function gull(S: SynthCore, out: AudioNode, t: number, d: number, from: number, to: number, peak: number) {
  const g = G(S)
  const bp = F(S, 'bandpass', 1800, 1.4)
  bp.connect(g).connect(out)
  const end = perc(g.gain, t, { a: 0.03, tau: d / 3, peak })
  const o = O(S, 'sawtooth', from, t, end)
  o.frequency.setValueAtTime(from, t)
  o.frequency.exponentialRampToValueAtTime(to, t + d)
  o.connect(bp)
}

/** A whistled glide with a little vibrato (a hawk, a bird). */
function whistle(S: SynthCore, out: AudioNode, t: number, d: number, from: number, to: number, peak: number, type: OscillatorType = 'sine') {
  const g = G(S)
  g.connect(out)
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(peak, t + Math.min(0.05, d / 4))
  g.gain.setTargetAtTime(0, t + d * 0.6, d / 5)
  const o = O(S, type, from, t, t + d * 1.6)
  o.frequency.setValueAtTime(from, t)
  o.frequency.exponentialRampToValueAtTime(to, t + d)
  const lfo = O(S, 'sine', 9, t, t + d * 1.6)
  lfo.connect(G(S, from * 0.012)).connect(o.frequency)
  o.connect(g)
}

/** A low groan of strained timber or ice: a saw wandering in pitch through a resonant band. */
function groan(S: SynthCore, out: AudioNode, t: number, d: number, hz: number, bandHz: number, peak: number) {
  const g = G(S)
  const bp = F(S, 'bandpass', bandHz, 4)
  bp.connect(g).connect(out)
  g.gain.setValueAtTime(0, t)
  drift(g.gain, t + 0.05, t + d, peak * 0.3, peak, 0.04, 0.12)
  g.gain.setTargetAtTime(0, t + d, 0.05)
  const o = O(S, 'sawtooth', hz, t, t + d + 0.4)
  drift(o.frequency, t, t + d, hz * 0.8, hz * 1.3, 0.08, 0.25)
  o.connect(bp)
}

/** Iron wheels over rail joints, far off: paired clacks with a rumble under them. */
function railClatter(S: SynthCore, out: AudioNode, t: number, d: number, peak: number) {
  const far = F(S, 'lowpass', 1400, 0.7)
  far.connect(out)
  const { gain } = band(S, far, t, t + d + 0.3, 'lowpass', 220, 0.8, 0)
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(peak * 0.6, t + d * 0.3)
  gain.gain.linearRampToValueAtTime(0, t + d)
  for (let at = t + 0.05; at < t + d - 0.1; at += 0.32) {
    for (const k of [0, 0.07]) noise(S, far, at + k, { type: 'bandpass', f: 1100, q: 3, a: 0.001, tau: 0.012, peak: peak * Math.sin((Math.PI * (at - t)) / d) })
  }
}

/** What a world's drawing gets from the engine: the synth's helpers and the ambience's own. */
export const AMBIENCE_KIT = { G, F, O, partial, noise, hitDrum, playInstrument, rand, drift, band, pulsed, babble, creak, gull, whistle, groan, railClatter }
export type WorldAmbienceDraw = (kit: typeof AMBIENCE_KIT) => WorldAmbience

const DETAIL_S = 2.2

/** Ambience keeps out of the kick and bass: nothing under ~50 Hz, steeper than the bake's own 32 Hz high-pass. */
function clearLows(S: SynthCore, out: AudioNode): AudioNode {
  const hp = F(S, 'highpass', 55, 0.7)
  hp.connect(out)
  return hp
}

/** Faded in, held, and faded out past the loop's end, both equal power: the bake folds the fade-out over the fade-in. */
function loopEnvelope(S: SynthCore, out: AudioNode, t: number): GainNode {
  const env = G(S, 0)
  env.connect(out)
  const n = 32
  const up = new Float32Array(n)
  const down = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    up[i] = Math.sin(((i / (n - 1)) * Math.PI) / 2)
    down[i] = Math.cos(((i / (n - 1)) * Math.PI) / 2)
  }
  env.gain.setValueCurveAtTime(up, t, AMBIENCE_XFADE_S)
  env.gain.setValueCurveAtTime(down, t + AMBIENCE_LOOP_S, AMBIENCE_XFADE_S)
  return env
}

export const AMBIENCE_RECIPES: readonly Recipe[] = [
  // Silence after the crossfade, past the bake's own fade at the slot's end, so only the envelope shapes the seam.
  { id: 'ambience', when: (b) => !!b.ambience, lengthS: () => AMBIENCE_LOOP_S + AMBIENCE_XFADE_S + 0.5, loopS: () => AMBIENCE_LOOP_S, render(S, out, t, b) {
    b.ambience!.bed(S, loopEnvelope(S, clearLows(S, out), t), t, t + AMBIENCE_LOOP_S + AMBIENCE_XFADE_S)
  } },
  { id: 'ambience.detail', when: (b) => !!b.ambience, variants: AMBIENCE_DETAILS, lengthS: () => DETAIL_S, render(S, out, t, b, variant) {
    b.ambience!.details[variant](S, clearLows(S, out), t, t + DETAIL_S)
  } },
]
