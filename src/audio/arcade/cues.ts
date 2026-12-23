/**
 * Each world's cue set (#1447): the wave tell, the FRENZY sting and its looping lift, the boss's arrival, hit and defeat,
 * the pickup and the results stars, voiced from the instruments of that world's score (its row in
 * `docs/audio/SOUND-BIBLE.md`) and played in its key. Level 1's set is here and plays in the menus too; every other world's is drawn in its own chunk
 * (`biomes/<biome>/cues.ts`) from the ambience kit and reaches the bake with its ambience (`WorldAmbience.cues`), so
 * only that world downloads it. The bake lengths are the recipes' (`recipes.ts`), the same in every world.
 */
import { keyNote } from '../sfxDesign'
import { hitDrum, playInstrument, toolbox, type SynthCore } from '../scrim/synth'
import type { BakeSpec } from './recipes'

const { noise, partial } = toolbox

type Cue = (S: SynthCore, out: AudioNode, t: number, b: BakeSpec) => void

export interface CueSet {
  /** Wave incoming: two beats from the beat it is quantised to. */
  tell: Cue
  /** FRENZY entry: two beats and a tail. */
  frenzy: Cue
  /** The band answers a Showstopper (#2367): two beats and a tail, from a beat after the blast. */
  showstopper: Cue
  /** One bar on the score's grid, looped while the 5× tier holds; it sits far under the music (`frenzyLift` −21 dB). */
  lift: Cue
  /** The boss arrives (3.2 s): the row's boss treatment in miniature. */
  arrival: Cue
  /** One boss hit (0.4 s), pitched up with the damage. */
  hit: Cue
  /** The boss falls (3.2 s): a major close in the world's band. */
  defeat: Cue
  /** A pickup collected (1.2 s): a run up the key. */
  pickup: Cue
  /** A results star (1.6 s) on scale degree `deg`; `i` 0–2, the third the biggest. */
  star: (S: SynthCore, out: AudioNode, t: number, b: BakeSpec, deg: number, i: number) => void
}

export function chord(S: SynthCore, out: AudioNode, inst: string, t: number, d: number, b: BakeSpec, degrees: readonly number[], octave: number, vel: number) {
  const v = vel / Math.sqrt(degrees.length)
  for (const deg of degrees) playInstrument(S, out, inst, t, d, keyNote(b.key, deg, octave), v)
}

export function run(S: SynthCore, out: AudioNode, inst: string, t: number, stepS: number, d: number, b: BakeSpec, degrees: readonly number[], octave: number, vel: number) {
  degrees.forEach((deg, i) => playInstrument(S, out, inst, t + i * stepS, d, keyNote(b.key, deg, octave), vel * (0.8 + 0.2 * (i / degrees.length))))
}

export const note = (b: BakeSpec, deg: number, octave = 0) => keyNote(b.key, deg, octave)
export const major = (b: BakeSpec): BakeSpec => ({ ...b, key: { tonic: b.key.tonic, minor: false } })
/** The dominant (V major, so harmonic minor too) as semitones over the tonic an octave down. */
export const DOMINANT = [7, 11, 14] as const

/** Level 1: the fairground band's orchestral stabs, brass, glock and gong (the set every world shared before #1447). */
export const FANFARE: CueSet = {
  // V then I on brass, a tom under each.
  tell(S, out, t, b) {
    for (const n of DOMINANT) playInstrument(S, out, 'brass', t, b.beatS * 0.4, b.key.tonic - 12 + n, 1.2 / Math.sqrt(3))
    hitDrum(S, out, 'tommid', t, 0.9)
    chord(S, out, 'brass', t + b.beatS, b.beatS * 0.9, b, [0, 2, 4, 7], 0, 1.3)
    hitDrum(S, out, 'tomlo', t + b.beatS, 1)
    hitDrum(S, out, 'crash', t + b.beatS, 0.45)
  },
  // Two brass stabs (tonic, then the octave), crash, kick and timpani, a glock run between.
  frenzy(S, out, t, b) {
    hitDrum(S, out, 'crash', t, 1)
    hitDrum(S, out, 'kick', t, 1)
    playInstrument(S, out, 'timpani', t, 0.4, note(b, 0, -2), 1)
    chord(S, out, 'brass', t, b.beatS * 0.45, b, [0, 2, 4, 7], 0, 1.3)
    run(S, out, 'glock', t + b.beatS * 0.25, b.beatS / 8, 0.06, b, [0, 2, 4, 7], 1, 0.7)
    chord(S, out, 'brass', t + b.beatS, b.beatS * 0.9, b, [0, 2, 4, 7], 1, 1.3)
    hitDrum(S, out, 'kick', t + b.beatS, 0.9)
    hitDrum(S, out, 'crash', t + b.beatS, 0.6)
  },
  // Three brass triplets on the tom, then the whole band's major chord with the glock running over it.
  showstopper(S, out, t, b) {
    for (let i = 0; i < 3; i++) {
      hitDrum(S, out, 'tommid', t + (i * b.beatS) / 3, 0.9)
      chord(S, out, 'brass', t + (i * b.beatS) / 3, b.beatS / 5, b, [0, 4], 0, 1)
    }
    const at = t + b.beatS
    hitDrum(S, out, 'crash', at, 0.8)
    hitDrum(S, out, 'kick', at, 1)
    chord(S, out, 'brass', at, b.beatS * 1.4, major(b), [0, 2, 4, 7], 0, 1.4)
    run(S, out, 'glock', at, 0.05, 0.1, major(b), [0, 2, 4, 7, 9, 11, 14], 1, 0.7)
  },
  // Sixteenth hats and a chip arpeggio.
  lift(S, out, t, b) {
    const step = b.beatS / 4
    const arp = [0, 2, 4, 7, 9, 7, 4, 2]
    for (let i = 0; i < b.beats * 4; i++) {
      hitDrum(S, out, 'hat', t + i * step, i % 2 ? 0.45 : 0.85)
      if (i % 2 === 0) playInstrument(S, out, 'chip', t + i * step, step * 0.9, note(b, arp[(i / 2) % arp.length], 1), 0.55)
    }
  },
  // Minor i → bVI → V on low brass and timpani, a gong under the last.
  arrival(S, out, t, b) {
    const root = b.key.tonic - 12
    const chords = [[0, 3, 7], [-4, 0, 3], [-5, -1, 2]]
    chords.forEach((c, i) => {
      const at = t + i * 0.32
      const last = i === chords.length - 1
      for (const n of c) playInstrument(S, out, 'brass', at, last ? 0.9 : 0.26, root + n, 0.75)
      playInstrument(S, out, 'timpani', at, 0.3, root - 12 + c[0], 1)
    })
    hitDrum(S, out, 'gong', t + 0.64, 0.9)
  },
  // A low tom and a metal clank.
  hit(S, out, t) {
    hitDrum(S, out, 'tomlo', t, 1)
    partial(S, out, t, 520, { type: 'square', a: 0.001, tau: 0.03, peak: 0.25 })
    partial(S, out, t, 1230, { a: 0.001, tau: 0.02, peak: 0.25 })
    noise(S, out, t, { type: 'bandpass', f: 2600, q: 2, a: 0.0005, tau: 0.01, peak: 0.4 })
  },
  // A low boom, crash and gong, then a major chord on brass with a glock run.
  defeat(S, out, t, b) {
    hitDrum(S, out, 'kick', t, 1)
    hitDrum(S, out, 'crash', t, 1)
    hitDrum(S, out, 'gong', t, 0.7)
    noise(S, out, t, { type: 'lowpass', f: 700, q: 0.5, a: 0.005, tau: 0.25, peak: 1 })
    const at = t + 0.18
    for (const n of [0, 4, 7, 12]) playInstrument(S, out, 'brass', at, 1, b.key.tonic + n, 0.6)
    run(S, out, 'glock', at, 0.05, 0.1, major(b), [0, 2, 4, 7, 9, 11, 14], 1, 0.7)
  },
  // A glock run up the key and a bell on the octave.
  pickup(S, out, t, b) {
    run(S, out, 'glock', t, 0.05, 0.08, b, [0, 2, 4, 7], 1, 1)
    playInstrument(S, out, 'bell', t + 0.2, 0.3, note(b, 7, 1), 0.8)
  },
  // Bell and glock.
  star(S, out, t, b, deg) {
    playInstrument(S, out, 'bell', t, 0.4, note(b, deg, 1), 0.9)
    playInstrument(S, out, 'glock', t, 0.2, note(b, deg, 2), 0.6)
  },
}

