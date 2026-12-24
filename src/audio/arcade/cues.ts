/**
 * Each world's cue set (#1447): the wave tell, the FRENZY sting and its looping lift, the boss's arrival, hit and defeat,
 * the pickup and the results stars, voiced from the instruments of that world's score (its row in
 * `docs/audio/SOUND-BIBLE.md`) and played in its key. Level 1's set is here and plays in the menus too; every other world's is drawn in its own chunk
 * (`biomes/<biome>/cues.ts`) for the `Band` a cue is handed and reaches the bake with its ambience (`WorldAmbience.cues`), so
 * only that world downloads it. The bake lengths are the recipes' (`recipes.ts`), the same in every world.
 */
import { keyNote } from '../sfxDesign'
import { hitDrum, playInstrument, toolbox, type SynthCore } from '../scrim/synth'
import type { BakeSpec } from './recipes'

const { noise, partial } = toolbox

/** The players a cue is written for, bound to its synth, output, start and key: `at` is seconds after the cue starts, notes are scale degrees of the key. */
export interface Band {
  hit(drum: string, at: number, vel: number): void
  /** One degree, or a chord sharing `vel` among its notes; `bend` semitones off them. */
  play(inst: string, at: number, d: number, degrees: number | readonly number[], octave: number, vel: number, bend?: number): void
  run(inst: string, at: number, stepS: number, d: number, degrees: readonly number[], octave: number, vel: number): void
  noise(at: number, o: Parameters<typeof noise>[3]): void
  partial(at: number, f: number, o: Parameters<typeof partial>[4]): void
  /** The same players in the parallel major. */
  major(): Band
}

export const bandFor = (S: SynthCore, out: AudioNode, t: number, b: BakeSpec): Band => ({
  hit: (drum, at, vel) => hitDrum(S, out, drum, t + at, vel),
  play: (inst, at, d, degrees, octave, vel, bend) => chord(S, out, inst, t + at, d, b, [degrees].flat(), octave, vel, bend),
  run: (inst, at, stepS, d, degrees, octave, vel) => run(S, out, inst, t + at, stepS, d, b, degrees, octave, vel),
  noise: (at, o) => noise(S, out, t + at, o),
  partial: (at, f, o) => partial(S, out, t + at, f, o),
  major: () => bandFor(S, out, t, major(b)),
})

type Cue = (band: Band, b: BakeSpec) => void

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
  star: (band: Band, deg: number, i: number) => void
}

export function chord(S: SynthCore, out: AudioNode, inst: string, t: number, d: number, b: BakeSpec, degrees: readonly number[], octave: number, vel: number, bend = 0) {
  const v = vel / Math.sqrt(degrees.length)
  for (const deg of degrees) playInstrument(S, out, inst, t, d, keyNote(b.key, deg, octave) + bend, v)
}

export function run(S: SynthCore, out: AudioNode, inst: string, t: number, stepS: number, d: number, b: BakeSpec, degrees: readonly number[], octave: number, vel: number) {
  degrees.forEach((deg, i) => playInstrument(S, out, inst, t + i * stepS, d, keyNote(b.key, deg, octave), vel * (0.8 + 0.2 * (i / degrees.length))))
}

export const note = (b: BakeSpec, deg: number, octave = 0) => keyNote(b.key, deg, octave)
const major = (b: BakeSpec): BakeSpec => ({ ...b, key: { tonic: b.key.tonic, minor: false } })
/** The dominant (V major, so harmonic minor too) as semitones over the tonic an octave down. */
const DOMINANT = [7, 11, 14] as const

/** Level 1: the fairground band's orchestral stabs, brass, glock and gong (the set every world shared before #1447). */
export const FANFARE: CueSet = {
  // V then I on brass, a tom under each.
  tell({ hit, play }, b) {
    for (const n of DOMINANT) play('brass', 0, b.beatS * 0.4, 0, -1, 1.2 / Math.sqrt(3), n)
    hit('tommid', 0, 0.9)
    play('brass', b.beatS, b.beatS * 0.9, [0, 2, 4, 7], 0, 1.3)
    hit('tomlo', b.beatS, 1)
    hit('crash', b.beatS, 0.45)
  },
  // Two brass stabs (tonic, then the octave), crash, kick and timpani, a glock run between.
  frenzy({ hit, play, run }, b) {
    hit('crash', 0, 1)
    hit('kick', 0, 1)
    play('timpani', 0, 0.4, 0, -2, 1)
    play('brass', 0, b.beatS * 0.45, [0, 2, 4, 7], 0, 1.3)
    run('glock', b.beatS * 0.25, b.beatS / 8, 0.06, [0, 2, 4, 7], 1, 0.7)
    play('brass', b.beatS, b.beatS * 0.9, [0, 2, 4, 7], 1, 1.3)
    hit('kick', b.beatS, 0.9)
    hit('crash', b.beatS, 0.6)
  },
  // Three brass triplets on the tom, then the whole band's major chord with the glock running over it.
  showstopper({ hit, play, major }, b) {
    for (let i = 0; i < 3; i++) {
      hit('tommid', (i * b.beatS) / 3, 0.9)
      play('brass', (i * b.beatS) / 3, b.beatS / 5, [0, 4], 0, 1)
    }
    const at = b.beatS
    hit('crash', at, 0.8)
    hit('kick', at, 1)
    major().play('brass', at, b.beatS * 1.4, [0, 2, 4, 7], 0, 1.4)
    major().run('glock', at, 0.05, 0.1, [0, 2, 4, 7, 9, 11, 14], 1, 0.7)
  },
  // Sixteenth hats and a chip arpeggio.
  lift({ hit, play }, b) {
    const step = b.beatS / 4
    const arp = [0, 2, 4, 7, 9, 7, 4, 2]
    for (let i = 0; i < b.beats * 4; i++) {
      hit('hat', i * step, i % 2 ? 0.45 : 0.85)
      if (i % 2 === 0) play('chip', i * step, step * 0.9, arp[(i / 2) % arp.length], 1, 0.55)
    }
  },
  // Minor i → bVI → V on low brass and timpani, a gong under the last.
  arrival({ hit, play }) {
    const chords = [[0, 3, 7], [-4, 0, 3], [-5, -1, 2]]
    chords.forEach((c, i) => {
      const at = i * 0.32
      const last = i === chords.length - 1
      for (const n of c) play('brass', at, last ? 0.9 : 0.26, 0, -1, 0.75, n)
      play('timpani', at, 0.3, 0, -2, 1, c[0])
    })
    hit('gong', 0.64, 0.9)
  },
  // A low tom and a metal clank.
  hit({ hit, noise, partial }) {
    hit('tomlo', 0, 1)
    partial(0, 520, { type: 'square', a: 0.001, tau: 0.03, peak: 0.25 })
    partial(0, 1230, { a: 0.001, tau: 0.02, peak: 0.25 })
    noise(0, { type: 'bandpass', f: 2600, q: 2, a: 0.0005, tau: 0.01, peak: 0.4 })
  },
  // A low boom, crash and gong, then a major chord on brass with a glock run.
  defeat({ hit, play, noise, major }) {
    hit('kick', 0, 1)
    hit('crash', 0, 1)
    hit('gong', 0, 0.7)
    noise(0, { type: 'lowpass', f: 700, q: 0.5, a: 0.005, tau: 0.25, peak: 1 })
    const at = 0.18
    for (const n of [0, 4, 7, 12]) play('brass', at, 1, 0, 0, 0.6, n)
    major().run('glock', at, 0.05, 0.1, [0, 2, 4, 7, 9, 11, 14], 1, 0.7)
  },
  // A glock run up the key and a bell on the octave.
  pickup({ play, run }) {
    run('glock', 0, 0.05, 0.08, [0, 2, 4, 7], 1, 1)
    play('bell', 0.2, 0.3, 7, 1, 0.8)
  },
  // Bell and glock.
  star({ play }, deg) {
    play('bell', 0, 0.4, deg, 1, 0.9)
    play('glock', 0, 0.2, deg, 2, 0.6)
  },
}

