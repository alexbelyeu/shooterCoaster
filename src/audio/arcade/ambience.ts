/**
 * Each world's ambience (#1446), drawn from noise and the synth's own helpers: the bed, one loop of `AMBIENCE_LOOP_S`
 * the bake folds over its start through an equal-power crossfade, and `AMBIENCE_DETAILS` one-shots the engine places
 * around the rider at the levels and on the schedule of its `spec`. Briefs: SOUND-BIBLE.md "World briefs".
 * The drawings themselves are each world's (`biomes/<biome>/ambience.ts`, on `World.ambience`), so they ship in its chunk;
 * this module holds the kit they draw with and the recipes that bake them.
 */
import { AMBIENCE_DETAILS, AMBIENCE_LOOP_S, AMBIENCE_XFADE_S, type AmbienceSpec } from '../ambience'
import { MISS } from '../sfxDesign'
import { hitDrum, playInstrument, toolbox, type SynthCore } from '../scrim/synth'
import { note, type CueSet } from './cues'
import { fall, flecks, glide, hiss, puff, ring, strike, sweep, thump, tone, type Layer, type Voice } from './layers'
import type { BakeSpec, Recipe } from './recipes'

const { G, F, O, perc, partial, noise, noiseSrc } = toolbox

export type AmbienceDraw = (S: SynthCore, out: AudioNode, t0: number, t1: number) => void
/** What a world's shots sound like (#1445). */
export interface WorldVoice {
  /** A transient (`click`, which the pickup guns take too), then a body and a short tail; `prize`, its prize gun's body (#2426). All gone in 150 ms; guns stay dry. */
  gun: { click: Voice; body: Voice; prize: Voice }
  /** The hit tick: short, high and dry, under the kills. */
  hit: Voice
  /** Its colour on a kill, over the family's body (`KILL_SOUNDS`: what the enemy was; this, where it died): it rings out in ~0.3 s, inside every family's length. */
  kill: (S: SynthCore, out: AudioNode, t: number, b: BakeSpec) => void
}
/** A world's bed, its `AMBIENCE_DETAILS` details, and their levels and schedule. */
export interface WorldAmbience {
  spec: AmbienceSpec
  bed: AmbienceDraw
  /** Exactly `AMBIENCE_DETAILS` of them: the bake indexes them by variant, and a missing one rejects the whole bank. */
  details: readonly [AmbienceDraw, AmbienceDraw, AmbienceDraw]
  /** The world's own SFX (the gym's catch and fire bell, the mine's echo and geode, the sky's cloud tear): baked into its levels' banks after the shared `RECIPES`, drawn in its chunk, off the shared JS. */
  sounds?: readonly Recipe[]
  /** The world's gun, hit and kill (`biomes/<biome>/voice.ts`), the shared `VOICES` (`recipes.ts`) when left out. */
  voice?: WorldVoice
  /** The world's cue set (#1447, `biomes/<biome>/cues.ts`), level 1's (`FANFARE`) when left out. */
  cues?: CueSet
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

/** A filter into `out` (q 0.7): by default a low-pass, a sound heard from far off, through a wall or down the street. */
function muffle(S: SynthCore, out: AudioNode, f: number, type: BiquadFilterType = 'lowpass') {
  const filter = F(S, type, f, 0.7)
  filter.connect(out)
  return filter
}

/** Reroutes `from` into `to` through a gain pulsing between 0 and 1 at `hz` (a cicada's or a rattle's buzz). */
function pulsed(S: SynthCore, from: AudioNode, to: AudioNode, type: OscillatorType, hz: number, t0: number, t1: number) {
  const gate = G(S, 0.5)
  from.disconnect()
  from.connect(gate).connect(to)
  O(S, type, hz, t0, t1).connect(G(S, 0.5)).connect(gate.gain)
}

/** Filtered noise held at `peak` from `t` to `end` (rising over `rise`, then falling with time constant `fadeTau`), its filter gliding `fromHz` to `toHz`; nothing under 50 Hz. */
export function pour(S: SynthCore, out: AudioNode, t: number, end: number, o: { type: BiquadFilterType; fromHz: number; toHz: number; q: number; peak: number; rise: number; fadeTau: number }) {
  const src = noiseSrc(S, t, end + o.fadeTau * 7)
  const f = F(S, o.type, o.fromHz, o.q)
  f.frequency.setValueAtTime(o.fromHz, t)
  f.frequency.exponentialRampToValueAtTime(o.toHz, end)
  const g = G(S)
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(o.peak, t + o.rise)
  g.gain.setValueAtTime(o.peak, end)
  g.gain.setTargetAtTime(0, end, o.fadeTau)
  src.connect(F(S, 'highpass', 50, 0.7)).connect(f).connect(g).connect(out)
}

/** What a shot that misses sounds like on the world's ground (#2657). */
const miss = (...layers: Layer[]): Recipe => ({ id: 'miss', lengthS: () => MISS.lengthS, render: (S, out, t) => strike(layers, S, out, t) })

/** What a world's drawing gets from the engine: the synth's helpers, the ambience's own, the cues' `note` (`cues.ts`), and the layers its `miss` and `voice` are built from (`layers.ts`). */
export const AMBIENCE_KIT = { G, F, O, perc, partial, noise, noiseSrc, hitDrum, playInstrument, rand, drift, band, muffle, pulsed, pour, note, tone, hiss, fall, thump, ring, glide, puff, flecks, strike, sweep, miss }
export type AmbienceKit = typeof AMBIENCE_KIT
export type WorldAmbienceDraw = (kit: AmbienceKit) => WorldAmbience

const DETAIL_S = 2.2

/** Faded in, held, and faded out past the loop's end, both equal power (three points, 0, ½ power and full): the bake folds the fade-out over the fade-in. */
function loopEnvelope(S: SynthCore, out: AudioNode, t: number): GainNode {
  const env = G(S, 0)
  env.connect(out)
  const up = Float32Array.of(0, Math.SQRT1_2, 1)
  const down = Float32Array.of(1, Math.SQRT1_2, 0)
  env.gain.setValueCurveAtTime(up, t, AMBIENCE_XFADE_S)
  env.gain.setValueCurveAtTime(down, t + AMBIENCE_LOOP_S, AMBIENCE_XFADE_S)
  return env
}

/** Ambience keeps out of the kick and bass: `muffle(…, 55, 'highpass')`, nothing under ~55 Hz, steeper than the bake's own 32 Hz high-pass. */
export const AMBIENCE_RECIPES: readonly Recipe[] = [
  // Silence after the crossfade, past the bake's own fade at the slot's end, so only the envelope shapes the seam.
  { id: 'ambience', when: (b) => !!b.ambience, lengthS: () => AMBIENCE_LOOP_S + AMBIENCE_XFADE_S + 0.5, loopS: () => AMBIENCE_LOOP_S, render(S, out, t, b) {
    b.ambience!.bed(S, loopEnvelope(S, muffle(S, out, 55, 'highpass'), t), t, t + AMBIENCE_LOOP_S + AMBIENCE_XFADE_S)
  } },
  { id: 'ambience.detail', when: (b) => !!b.ambience, variants: AMBIENCE_DETAILS, lengthS: () => DETAIL_S, render(S, out, t, b, variant) {
    b.ambience!.details[variant](S, muffle(S, out, 55, 'highpass'), t, t + DETAIL_S)
  } },
]
