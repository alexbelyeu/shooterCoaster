/**
 * Each world's cue set (#1447): the wave tell, the FRENZY sting and its looping lift, the boss's arrival, hit and defeat,
 * the pickup and the results stars, voiced from the instruments of that world's score (its row in
 * `docs/audio/SOUND-BIBLE.md`) and played in its key. `SFX_COLOUR[biome].cue` picks the set; the bake lengths are the
 * recipes' (`recipes.ts`), the same in every world.
 */
import { keyNote } from '../sfxDesign'
import type { CueVoice } from '../sfxColour'
import { hitDrum, playInstrument, toolbox, type SynthCore } from '../scrim/synth'
import type { BakeSpec } from './recipes'

const { noise, partial } = toolbox

type Cue = (S: SynthCore, out: AudioNode, t: number, b: BakeSpec) => void

export interface CueSet {
  /** Wave incoming: two beats from the beat it is quantised to. */
  tell: Cue
  /** FRENZY entry: two beats and a tail. */
  frenzy: Cue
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

const note = (b: BakeSpec, deg: number, octave = 0) => keyNote(b.key, deg, octave)
const major = (b: BakeSpec): BakeSpec => ({ ...b, key: { tonic: b.key.tonic, minor: false } })
/** The dominant (V major, so harmonic minor too) as semitones over the tonic an octave down. */
const DOMINANT = [7, 11, 14] as const

/** A dub delay: the strike, then `throws` repeats `gapS` apart, each `fb` quieter. */
function echoes(t: number, gapS: number, throws: number, fb: number, strike: (at: number, vel: number) => void) {
  for (let i = 0; i <= throws; i++) strike(t + i * gapS, Math.pow(fb, i))
}

/** A bullwhip: the swish, then the crack. */
function whip(S: SynthCore, out: AudioNode, t: number, vel: number) {
  noise(S, out, t, { type: 'bandpass', f: 1400, q: 0.8, a: 0.03, tau: 0.03, peak: 0.25 * vel })
  noise(S, out, t + 0.07, { type: 'highpass', f: 2600, q: 0.7, a: 0.0005, tau: 0.012, peak: 1.1 * vel })
}

/** A steam valve venting. */
function steam(S: SynthCore, out: AudioNode, t: number, tau: number, vel: number) {
  noise(S, out, t, { type: 'highpass', f: 4200, q: 0.5, a: 0.02, tau, peak: 0.35 * vel })
}

/** Level 1: the fairground band's orchestral stabs, brass, glock and gong (the set every world shared before #1447). */
const FANFARE: CueSet = {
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

/** Level 2: the standoff. Twang, castanets, a whip, a mariachi trumpet pair, the tolling bell and the whistle; dry. */
const STANDOFF: CueSet = {
  // The twang's low fifth under a castanet roll, then the i chord strummed and a whip crack.
  tell(S, out, t, b) {
    hitDrum(S, out, 'castanet', t, 1)
    playInstrument(S, out, 'twang', t, b.beatS * 0.6, note(b, 4, -1), 1)
    for (const [i, deg] of [0, 2, 4, 7].entries()) playInstrument(S, out, 'twang', t + b.beatS + i * 0.012, b.beatS * 1.2, note(b, deg, -1), 0.75)
    hitDrum(S, out, 'block', t + b.beatS, 0.9)
    whip(S, out, t + b.beatS - 0.07, 0.9)
  },
  // The mariachi pair in thirds on a swung pickup into the beat, castanets, a whip on the second.
  frenzy(S, out, t, b) {
    const swung = b.beatS * 2 / 3
    hitDrum(S, out, 'castanet', t, 1)
    hitDrum(S, out, 'kick', t, 0.9)
    for (const [at, low, d] of [[t, 2, swung * 0.8], [t + swung, 4, b.beatS * 0.3], [t + b.beatS, 7, b.beatS * 1.1]] as const) {
      playInstrument(S, out, 'trumpet', at, d, note(b, low, 0), 0.75)
      playInstrument(S, out, 'trumpet', at, d, note(b, low + 2, 0), 0.6)
    }
    whip(S, out, t + b.beatS - 0.07, 1)
    hitDrum(S, out, 'kick', t + b.beatS, 0.8)
    hitDrum(S, out, 'castanet', t + b.beatS, 0.7)
  },
  // The gallop: a block on each beat and its swung upbeat, castanets on two and four, the twang walking the triad.
  lift(S, out, t, b) {
    const arp = [0, 4, 7, 4]
    for (let i = 0; i < b.beats; i++) {
      const at = t + i * b.beatS
      hitDrum(S, out, 'block', at, 0.8)
      hitDrum(S, out, 'block', at + b.beatS * 2 / 3, 0.45)
      if (i % 2) hitDrum(S, out, 'castanet', at, 0.6)
      playInstrument(S, out, 'twang', at, b.beatS * 0.5, note(b, arp[i % arp.length], -1), 0.5)
    }
  },
  // The standoff: a tolling bell, a rattlesnake shaker, the whistle falling from the fifth.
  arrival(S, out, t, b) {
    for (const at of [0, 1.05, 2.1]) playInstrument(S, out, 'bell', t + at, 0.6, note(b, 0, -1), 0.9)
    for (let i = 0; i < 22; i++) hitDrum(S, out, 'shaker', t + 0.3 + i * 0.03, 0.35 + 0.25 * Math.sin(i * 0.6) ** 2)
    playInstrument(S, out, 'whistle', t + 0.55, 0.7, note(b, 4, 1), 0.8)
    playInstrument(S, out, 'whistle', t + 1.35, 1.1, note(b, 0, 1), 0.7)
  },
  // A block knock and the twang's low root.
  hit(S, out, t, b) {
    hitDrum(S, out, 'block', t, 1)
    playInstrument(S, out, 'twang', t, 0.08, note(b, 0, -1), 0.9)
    noise(S, out, t, { type: 'highpass', f: 3000, q: 0.7, a: 0.0005, tau: 0.008, peak: 0.5 })
  },
  // A whip crack, the twang's major chord left ringing, the trumpet pair on the third and fifth, the bell tolling it out.
  defeat(S, out, t, b) {
    const m = major(b)
    whip(S, out, t, 1.1)
    hitDrum(S, out, 'kick', t + 0.07, 1)
    for (const [i, deg] of [0, 2, 4, 7].entries()) playInstrument(S, out, 'twang', t + 0.07 + i * 0.015, 2.2, note(m, deg, -1), 0.8)
    playInstrument(S, out, 'trumpet', t + 0.3, 1.1, note(m, 2, 0), 0.7)
    playInstrument(S, out, 'trumpet', t + 0.3, 1.1, note(m, 4, 0), 0.6)
    playInstrument(S, out, 'bell', t + 1.5, 0.6, note(m, 0, 0), 0.7)
  },
  // The twang up the key and the whistle on the octave.
  pickup(S, out, t, b) {
    run(S, out, 'twang', t, 0.06, 0.12, b, [0, 2, 4, 7], 0, 1)
    playInstrument(S, out, 'whistle', t + 0.24, 0.35, note(b, 7, 1), 0.7)
  },
  // A twang pluck under the whistle.
  star(S, out, t, b, deg, i) {
    playInstrument(S, out, 'twang', t, 0.4, note(b, deg, 0), 0.9)
    playInstrument(S, out, 'whistle', t + 0.02, 0.3 + i * 0.25, note(b, deg, 1), 0.55)
  },
}

/** Level 3: the dub. Melodica and skank thrown into a dotted-eighth echo, an 808 drop, the siren. */
const DUB: CueSet = {
  // A melodica stab thrown into the echo, then the one-drop: kick and rim together, echoed.
  tell(S, out, t, b) {
    const gap = b.beatS * 0.75
    echoes(t, gap, 3, 0.5, (at, v) => chord(S, out, 'melodica', at, 0.16, b, [4, 6, 8], 0, 1.1 * v))
    hitDrum(S, out, 'kick808', t + b.beatS, 1)
    echoes(t + b.beatS, gap, 2, 0.45, (at, v) => hitDrum(S, out, 'rim', at, v))
  },
  // The dub siren wailing over an 808 drop, the melodica chord thrown into the echo on the second beat.
  frenzy(S, out, t, b) {
    hitDrum(S, out, 'kick808', t, 1)
    playInstrument(S, out, 'siren', t, b.beatS * 2 + 0.6, note(b, 4, 1), 1)
    echoes(t + b.beatS, b.beatS * 0.75, 2, 0.5, (at, v) => chord(S, out, 'melodica', at, 0.18, b, [0, 2, 4], 1, 1.1 * v))
    hitDrum(S, out, 'rim', t + b.beatS, 0.9)
  },
  // The skank on every offbeat, the rim on three with its echo.
  lift(S, out, t, b) {
    for (let i = 0; i < b.beats; i++) chord(S, out, 'organ', t + (i + 0.5) * b.beatS, b.beatS * 0.15, b, [0, 2, 4], 0, 0.8)
    echoes(t + 2 * b.beatS, b.beatS * 0.75, 1, 0.45, (at, v) => hitDrum(S, out, 'rim', at, 0.8 * v))
  },
  // The dub-out: an 808 drop, the sub bass an octave down, the melodica's last phrase thrown into long feedback.
  arrival(S, out, t, b) {
    hitDrum(S, out, 'kick808', t, 1)
    playInstrument(S, out, 'synbass', t, 1.4, note(b, 0, -2), 0.9)
    const gap = 0.3
    for (const [at, deg] of [[0.1, 4], [0.5, 2], [0.9, 0]] as const) {
      echoes(t + at, gap, 4, 0.55, (e, v) => playInstrument(S, out, 'melodica', e, 0.2, note(b, deg, 1), 0.8 * v))
    }
    echoes(t + 1.6, gap, 3, 0.5, (at, v) => hitDrum(S, out, 'rim', at, v))
  },
  // A rim and the 808 under it.
  hit(S, out, t) {
    hitDrum(S, out, 'rim', t, 1)
    hitDrum(S, out, 'kick808', t, 0.6)
  },
  // The siren up a fourth, an 808 drop, the melodica's major chord and the steel drum thrown into the echo.
  defeat(S, out, t, b) {
    const m = major(b)
    hitDrum(S, out, 'kick808', t, 1)
    playInstrument(S, out, 'siren', t, 2.2, note(m, 0, 1), 0.8)
    echoes(t + 0.2, 0.35, 4, 0.55, (at, v) => chord(S, out, 'melodica', at, 0.3, m, [0, 2, 4], 1, 1.2 * v))
    run(S, out, 'steeldrum', t + 0.2, 0.09, 0.12, m, [0, 2, 4, 7], 1, 0.8)
  },
  // The steel drum up the key, its top note thrown into the echo.
  pickup(S, out, t, b) {
    run(S, out, 'steeldrum', t, 0.06, 0.1, b, [0, 2, 4], 1, 1)
    echoes(t + 0.18, 0.2, 3, 0.5, (at, v) => playInstrument(S, out, 'steeldrum', at, 0.12, note(b, 7, 1), v))
  },
  // A melodica note with the steel drum's echo after it.
  star(S, out, t, b, deg, i) {
    playInstrument(S, out, 'melodica', t, 0.25 + i * 0.2, note(b, deg, 1), 0.8)
    echoes(t, 0.22, 2 + i, 0.5, (at, v) => playInstrument(S, out, 'steeldrum', at, 0.1, note(b, deg, 2), 0.6 * v))
  },
}

/** Level 4: the waltz. Celesta, glass harmonica, sleigh bells and high pizz; no low end, apart from the Yeti's. */
const WALTZ: CueSet = {
  // The dominant on celesta under the sleigh bells, then the glass harmonica's i chord with the triangle.
  tell(S, out, t, b) {
    hitDrum(S, out, 'sleighbells', t, 0.9)
    for (const n of DOMINANT) playInstrument(S, out, 'celesta', t, b.beatS * 0.6, b.key.tonic + n, 0.7)
    chord(S, out, 'glass', t + b.beatS, b.beatS * 2, b, [0, 2, 4], 1, 1.2)
    playInstrument(S, out, 'celesta', t + b.beatS, b.beatS, note(b, 7, 1), 0.8)
    hitDrum(S, out, 'tri', t + b.beatS, 0.8)
    hitDrum(S, out, 'sleighbells', t + b.beatS, 1)
  },
  // Sleigh bells on every eighth, the celesta skating up the key, the glass chord on the second beat.
  frenzy(S, out, t, b) {
    for (let i = 0; i < 4; i++) hitDrum(S, out, 'sleighbells', t + i * b.beatS / 2, i % 2 ? 0.6 : 1)
    run(S, out, 'celesta', t, b.beatS / 4, b.beatS / 4, b, [0, 2, 4, 7], 1, 0.9)
    chord(S, out, 'glass', t + b.beatS, b.beatS * 2, b, [0, 2, 4, 7], 1, 1.3)
    hitDrum(S, out, 'tri', t + b.beatS, 1)
  },
  // The oom-pah-pah up high: pizz on one, a celesta dyad on two and three, sleigh bells on every eighth.
  lift(S, out, t, b) {
    for (let i = 0; i < b.beats; i++) {
      const at = t + i * b.beatS
      if (i % 3 === 0) playInstrument(S, out, 'pizz', at, b.beatS * 0.5, note(b, 0, 0), 0.8)
      else chord(S, out, 'celesta', at, b.beatS * 0.4, b, [2, 4], 1, 0.6)
      hitDrum(S, out, 'sleighbells', at, 0.55)
      hitDrum(S, out, 'sleighbells', at + b.beatS / 2, 0.3)
    }
  },
  // The danse macabre: low pizz and timpani on the hemiola's cross-beat, the glass harmonica bending out of tune.
  arrival(S, out, t, b) {
    for (let i = 0; i < 6; i++) {
      playInstrument(S, out, 'pizz', t + i * 0.36, 0.2, note(b, i % 2 ? 4 : 0, -1), 0.9)
      if (i % 2 === 0) playInstrument(S, out, 'timpani', t + i * 0.36, 0.3, note(b, 0, -1), 0.8)
    }
    playInstrument(S, out, 'glass', t + 0.2, 2.4, note(b, 4, 1), 0.9)
    playInstrument(S, out, 'glass', t + 0.9, 1.8, note(b, 4, 1) - 0.45, 0.6)
    playInstrument(S, out, 'glass', t + 1.4, 1.5, note(b, 3, 1) + 0.3, 0.5)
  },
  // A mid tom under a glass ping.
  hit(S, out, t, b) {
    hitDrum(S, out, 'tommid', t, 0.9)
    playInstrument(S, out, 'celesta', t, 0.08, note(b, 7, 1), 0.9)
  },
  // The waltz snaps back: a celesta run, the glass harmonica's major chord, sleigh bells and the triangle.
  defeat(S, out, t, b) {
    const m = major(b)
    hitDrum(S, out, 'tri', t, 1)
    for (let i = 0; i < 6; i++) hitDrum(S, out, 'sleighbells', t + i * 0.17, 1 - i * 0.12)
    run(S, out, 'celesta', t + 0.05, 0.06, 0.15, m, [0, 2, 4, 7, 9, 11, 14], 1, 0.9)
    chord(S, out, 'glass', t + 0.45, 2.2, m, [0, 2, 4, 7], 1, 1.4)
  },
  // The celesta up the key, the glass harmonica on the octave.
  pickup(S, out, t, b) {
    run(S, out, 'celesta', t, 0.05, 0.1, b, [0, 2, 4, 7], 1, 1)
    playInstrument(S, out, 'glass', t + 0.2, 0.6, note(b, 7, 1), 0.8)
  },
  // Celesta and glass.
  star(S, out, t, b, deg, i) {
    playInstrument(S, out, 'celesta', t, 0.3, note(b, deg, 1), 0.9)
    playInstrument(S, out, 'glass', t, 0.4 + i * 0.3, note(b, deg, 1), 0.6)
  },
}

/** Level 5: the forge. Drop-C power chords, anvils, a big kick, the choir, steam. */
const FORGE: CueSet = {
  // Two palm-muted chugs on the root, then the power chord rung out with an anvil and the big kick.
  tell(S, out, t, b) {
    const step = b.beatS / 4
    for (let i = 0; i < 2; i++) {
      chord(S, out, 'distguitar', t + i * step, step * 0.6, b, [0, 4], -2, 1)
      hitDrum(S, out, 'bigkick', t + i * step, 0.9)
    }
    chord(S, out, 'distguitar', t + b.beatS, b.beatS * 1.2, b, [0, 4, 7], -2, 1.2)
    hitDrum(S, out, 'bigkick', t + b.beatS, 1)
    hitDrum(S, out, 'anvil', t + b.beatS, 1)
  },
  // A sixteenth chug through the first beat, the choir's chord and the power chord on the second, anvil and crash.
  frenzy(S, out, t, b) {
    const step = b.beatS / 4
    for (let i = 0; i < 4; i++) chord(S, out, 'distguitar', t + i * step, step * 0.6, b, [0, 4], -2, i ? 0.8 : 1.1)
    hitDrum(S, out, 'bigkick', t, 1)
    hitDrum(S, out, 'anvil', t, 1)
    chord(S, out, 'choir', t + b.beatS, b.beatS * 1.6, b, [0, 2, 4], 0, 1.2)
    chord(S, out, 'distguitar', t + b.beatS, b.beatS * 1.4, b, [0, 4, 7], -2, 1.2)
    hitDrum(S, out, 'bigkick', t + b.beatS, 1)
    hitDrum(S, out, 'crash', t + b.beatS, 0.7)
    hitDrum(S, out, 'anvil', t + b.beatS, 0.8)
  },
  // The machine grid: a muted chug on every sixteenth, the anvil on the backbeat.
  lift(S, out, t, b) {
    const step = b.beatS / 4
    for (let i = 0; i < b.beats * 4; i++) playInstrument(S, out, 'distguitar', t + i * step, step * 0.5, note(b, 0, -2), i % 4 ? 0.45 : 0.8)
    for (let i = 1; i < b.beats; i += 2) hitDrum(S, out, 'anvil', t + i * b.beatS, 0.6)
  },
  // Doom half-time: the lowest string rings, the choir holds a long minor chord, one anvil strike, then another.
  arrival(S, out, t, b) {
    hitDrum(S, out, 'bigkick', t, 1)
    hitDrum(S, out, 'anvil', t, 1)
    chord(S, out, 'distguitar', t, 2.4, b, [0, 4], -2, 1.2)
    chord(S, out, 'choir', t + 0.1, 2.6, b, [0, 2, 4], -1, 1.3)
    hitDrum(S, out, 'bigkick', t + 1.5, 0.9)
    hitDrum(S, out, 'anvil', t + 1.5, 0.8)
    steam(S, out, t + 1.6, 0.5, 1)
  },
  // An anvil on the big kick, a breath of steam.
  hit(S, out, t) {
    hitDrum(S, out, 'anvil', t, 0.9)
    hitDrum(S, out, 'bigkick', t, 0.6)
    steam(S, out, t + 0.02, 0.06, 0.6)
  },
  // Big kick, crash and anvil, the choir's major chord over the power chord ringing, the valves venting.
  defeat(S, out, t, b) {
    const m = major(b)
    hitDrum(S, out, 'bigkick', t, 1)
    hitDrum(S, out, 'crash', t, 1)
    hitDrum(S, out, 'anvil', t, 1)
    chord(S, out, 'distguitar', t, 2, m, [0, 4, 7], -2, 1.1)
    chord(S, out, 'choir', t + 0.15, 2.4, m, [0, 2, 4, 7], 0, 1.4)
    steam(S, out, t + 0.3, 0.7, 1.2)
  },
  // The bell up the key over one light anvil.
  pickup(S, out, t, b) {
    hitDrum(S, out, 'anvil', t, 0.5)
    run(S, out, 'bell', t, 0.055, 0.1, b, [0, 2, 4, 7], 0, 0.9)
  },
  // The choir on the note, an anvil under it.
  star(S, out, t, b, deg, i) {
    playInstrument(S, out, 'choir', t, 0.4 + i * 0.35, note(b, deg, 0), 0.9)
    hitDrum(S, out, 'anvil', t, 0.4 + i * 0.2)
  },
}

/** Level 6: the aerobics class. Synth brass, 909 claps, cowbell, synth toms, the slap bass, the vocoder's "one more!". */
const AEROBICS: CueSet = {
  // A synth-brass stab on the dominant with a clap and cowbell, then the i chord on the 808 and gated snare.
  tell(S, out, t, b) {
    for (const n of DOMINANT) playInstrument(S, out, 'synbrass', t, b.beatS * 0.3, b.key.tonic - 12 + n, 0.6)
    hitDrum(S, out, 'clap909', t, 0.9)
    hitDrum(S, out, 'cowbell', t, 0.7)
    chord(S, out, 'synbrass', t + b.beatS, b.beatS * 0.7, b, [0, 2, 4, 7], 0, 1.1)
    hitDrum(S, out, 'kick808', t + b.beatS, 1)
    hitDrum(S, out, 'gatesnare', t + b.beatS, 0.8)
  },
  // A synth-tom fill down through the first beat, then the brass stab, clap and the vocoder's "one more!".
  frenzy(S, out, t, b) {
    const step = b.beatS / 4
    for (const [i, tom] of ['syntomhi', 'syntomhi', 'syntommid', 'syntomlo'].entries()) hitDrum(S, out, tom, t + i * step, 0.9)
    hitDrum(S, out, 'kick808', t, 1)
    chord(S, out, 'synbrass', t + b.beatS, b.beatS * 0.8, b, [0, 2, 4, 7], 1, 1.1)
    hitDrum(S, out, 'kick808', t + b.beatS, 1)
    hitDrum(S, out, 'clap909', t + b.beatS, 1)
    playInstrument(S, out, 'vocoder', t + b.beatS, b.beatS * 0.35, note(b, 4, 0), 0.8)
    playInstrument(S, out, 'vocoder', t + b.beatS * 1.5, b.beatS * 0.6, note(b, 7, 0), 0.9)
  },
  // The workout pocket: the slap bass's octaves on the sixteenths, claps on two and four, a cowbell on the offbeats.
  lift(S, out, t, b) {
    const step = b.beatS / 4
    for (let i = 0; i < b.beats * 4; i++) {
      if (i % 4 !== 1) playInstrument(S, out, 'fmbass', t + i * step, step * 0.5, note(b, 0, i % 2 ? -1 : -2), i % 4 ? 0.35 : 0.6)
      if (i % 4 === 2) hitDrum(S, out, 'cowbell', t + i * step, 0.45)
    }
    for (let i = 1; i < b.beats; i += 2) hitDrum(S, out, 'clap909', t + i * b.beatS, 0.6)
  },
  // The final set: a cowbell count-off, then the brass chord climbing a tone at a time, a synth-tom fill to finish.
  arrival(S, out, t, b) {
    for (let i = 0; i < 4; i++) hitDrum(S, out, 'cowbell', t + i * 0.25, i === 3 ? 1 : 0.75)
    for (let k = 0; k < 3; k++) {
      const at = t + 1 + k * 0.55
      for (const deg of [0, 2, 4]) playInstrument(S, out, 'synbrass', at, 0.4, note(b, deg, 0) + 2 * k, 0.6)
      hitDrum(S, out, 'kick808', at, 1)
      hitDrum(S, out, 'gatesnare', at + 0.27, 0.7)
    }
    for (const [i, tom] of ['syntomhi', 'syntommid', 'syntomlo'].entries()) hitDrum(S, out, tom, t + 2.65 + i * 0.09, 0.9)
  },
  // A low synth tom and a clap.
  hit(S, out, t) {
    hitDrum(S, out, 'syntomlo', t, 1)
    hitDrum(S, out, 'clap909', t, 0.5)
  },
  // The gated snare and the 808, the brass's major chord, a tom fill down and the FM bell running up.
  defeat(S, out, t, b) {
    const m = major(b)
    hitDrum(S, out, 'kick808', t, 1)
    hitDrum(S, out, 'gatesnare', t, 1)
    chord(S, out, 'synbrass', t, 1.2, m, [0, 2, 4, 7], 0, 1.3)
    for (const [i, tom] of ['syntomhi', 'syntommid', 'syntomlo'].entries()) hitDrum(S, out, tom, t + 0.45 + i * 0.1, 0.8)
    run(S, out, 'fmbell', t + 0.8, 0.06, 0.12, m, [0, 2, 4, 7, 9, 11, 14], 1, 0.8)
  },
  // The FM bell up the key over a cowbell.
  pickup(S, out, t, b) {
    hitDrum(S, out, 'cowbell', t, 0.6)
    run(S, out, 'fmbell', t, 0.05, 0.1, b, [0, 2, 4, 7], 1, 1)
  },
  // An FM bell over a synth-brass swell.
  star(S, out, t, b, deg, i) {
    playInstrument(S, out, 'fmbell', t, 0.3, note(b, deg, 1), 0.9)
    playInstrument(S, out, 'synbrass', t, 0.25 + i * 0.3, note(b, deg, 0), 0.5)
  },
}

/** Level 7: the noir club. Muted trumpet, a Rhodes minor ninth, a crushed kit, the turntable, vinyl. */
const NOIR: CueSet = {
  // The muted trumpet on the fifth with a rimshot, then the Rhodes' minor ninth on the kick, under the record's crackle.
  tell(S, out, t, b) {
    playInstrument(S, out, 'vinyl', t, b.beatS * 2 + 0.6, note(b, 0, 0), 0.7)
    playInstrument(S, out, 'mutetrumpet', t, b.beatS * 0.7, note(b, 4, 0), 0.9)
    hitDrum(S, out, 'rim', t, 0.9)
    chord(S, out, 'epiano', t + b.beatS, b.beatS * 1.2, b, [0, 2, 4, 6, 8], -1, 1.3)
    hitDrum(S, out, 'kick', t + b.beatS, 1)
    playInstrument(S, out, 'mutetrumpet', t + b.beatS, b.beatS * 0.9, note(b, 2, 0), 0.8)
  },
  // A scratch into the break, the Rhodes chord twice, the trumpet held over the snare.
  frenzy(S, out, t, b) {
    hitDrum(S, out, 'scratch', t, 1)
    hitDrum(S, out, 'kick', t, 1)
    chord(S, out, 'epiano', t, b.beatS * 0.5, b, [0, 2, 4, 6, 8], -1, 1.2)
    chord(S, out, 'epiano', t + b.beatS, b.beatS * 1.2, b, [0, 2, 4, 6, 8], -1, 1.2)
    hitDrum(S, out, 'snare', t + b.beatS, 0.9)
    playInstrument(S, out, 'mutetrumpet', t + b.beatS, b.beatS * 1.3, note(b, 7, 0), 0.9)
    hitDrum(S, out, 'glitch', t + b.beatS * 1.75, 0.6)
  },
  // The dusty break swung: hats on the lazy sixteenths, rims on two and four, the upright walking.
  lift(S, out, t, b) {
    const step = b.beatS / 4
    const walk = [0, 2, 4, 5]
    for (let i = 0; i < b.beats * 4; i++) hitDrum(S, out, 'hat', t + i * step + (i % 2 ? step * 0.2 : 0), i % 2 ? 0.35 : 0.6)
    for (let i = 0; i < b.beats; i++) {
      playInstrument(S, out, 'upright', t + i * b.beatS, b.beatS * 0.8, note(b, walk[i % walk.length], -2), 0.6)
      if (i % 2) hitDrum(S, out, 'rim', t + i * b.beatS, 0.6)
    }
  },
  // A scratch, the upright's low root, the trumpet's phrase falling over the record, a glitch to cut it.
  arrival(S, out, t, b) {
    hitDrum(S, out, 'scratch', t, 1)
    hitDrum(S, out, 'kick', t, 1)
    playInstrument(S, out, 'vinyl', t, 3, note(b, 0, 0), 0.9)
    playInstrument(S, out, 'upright', t, 1.6, note(b, 0, -2), 1)
    for (const [at, deg, d] of [[0.3, 4, 0.5], [0.85, 3, 0.5], [1.4, 1, 1.1]] as const) playInstrument(S, out, 'mutetrumpet', t + at, d, note(b, deg, 0), 0.85)
    hitDrum(S, out, 'glitch', t + 2.6, 0.8)
  },
  // A rimshot on the kick with a glitch.
  hit(S, out, t) {
    hitDrum(S, out, 'rim', t, 1)
    hitDrum(S, out, 'kick', t, 0.6)
    hitDrum(S, out, 'glitch', t, 0.35)
  },
  // A scratch, the Rhodes' major ninth, the trumpet on the third, the vibes running up.
  defeat(S, out, t, b) {
    const m = major(b)
    hitDrum(S, out, 'scratch', t, 1)
    hitDrum(S, out, 'kick', t, 1)
    chord(S, out, 'epiano', t + 0.15, 2, m, [0, 2, 4, 6, 8], -1, 1.4)
    playInstrument(S, out, 'mutetrumpet', t + 0.3, 1.4, note(m, 2, 0), 0.8)
    run(S, out, 'vibes', t + 0.6, 0.07, 0.2, m, [0, 2, 4, 6, 7, 9], 0, 0.8)
    playInstrument(S, out, 'vinyl', t, 2.6, note(b, 0, 0), 0.7)
  },
  // The vibes up the key, the Rhodes on the octave.
  pickup(S, out, t, b) {
    run(S, out, 'vibes', t, 0.06, 0.15, b, [0, 2, 4, 7], 0, 1)
    playInstrument(S, out, 'epiano', t + 0.24, 0.4, note(b, 7, 0), 0.7)
  },
  // Vibes over the Rhodes.
  star(S, out, t, b, deg, i) {
    playInstrument(S, out, 'vibes', t, 0.4 + i * 0.2, note(b, deg, 0), 0.9)
    playInstrument(S, out, 'epiano', t, 0.4 + i * 0.3, note(b, deg, -1), 0.6)
  },
}

/** Level 8: the drum ensemble. The talking drum calls, log drums, tumba and congas answer with a shout; marimba. */
const ENSEMBLE: CueSet = {
  // The talking drum's call, bent down from the fifth, then the ensemble's answer and a "hey!".
  tell(S, out, t, b) {
    const pulse = b.beatS / 3
    playInstrument(S, out, 'talkingdrum', t, pulse * 1.5, note(b, 4, -1), 1)
    playInstrument(S, out, 'talkingdrum', t + pulse * 2, pulse, note(b, 2, -1), 0.8)
    playInstrument(S, out, 'logdrum', t + b.beatS, 0.3, note(b, 0, -1), 1)
    playInstrument(S, out, 'logdrum', t + b.beatS, 0.3, note(b, 4, -1), 0.8)
    hitDrum(S, out, 'tumba', t + b.beatS, 1)
    hitDrum(S, out, 'conga', t + b.beatS, 0.9)
    hitDrum(S, out, 'shout', t + b.beatS, 0.8)
  },
  // Unison hits on the rolling triplets, the marimba chord and a loud "HEY!" on the second beat.
  frenzy(S, out, t, b) {
    const pulse = b.beatS / 3
    for (const p of [0, 2, 3]) {
      hitDrum(S, out, 'tumba', t + p * pulse, p === 3 ? 1 : 0.8)
      hitDrum(S, out, 'conga', t + p * pulse, 0.7)
      playInstrument(S, out, 'logdrum', t + p * pulse, 0.25, note(b, p === 3 ? 0 : 4, -1), 0.9)
    }
    chord(S, out, 'marimba', t + b.beatS, b.beatS, b, [0, 2, 4, 7], 0, 1.2)
    hitDrum(S, out, 'shout', t + b.beatS, 1)
    for (let p = 4; p < 9; p++) hitDrum(S, out, 'shaker', t + p * pulse, 0.5)
  },
  // The bell timeline over the bar's twelve pulses, a shaker on each, the marimba on the beats.
  lift(S, out, t, b) {
    const pulse = b.beatS / 3
    const bell = [1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1]
    const arp = [0, 4, 2, 4]
    for (let p = 0; p < b.beats * 3; p++) {
      if (bell[p % bell.length]) hitDrum(S, out, 'cowbell', t + p * pulse, 0.5)
      hitDrum(S, out, 'shaker', t + p * pulse, p % 3 ? 0.25 : 0.45)
      if (p % 3 === 0) playInstrument(S, out, 'marimba', t + p * pulse, pulse * 2, note(b, arp[(p / 3) % arp.length], 0), 0.6)
    }
  },
  // Call and response: the talking drum calls twice, the ensemble answers louder, then every drum on the guardian's steps.
  arrival(S, out, t, b) {
    for (const [call, deg] of [[0, 4], [0.7, 2]] as const) {
      playInstrument(S, out, 'talkingdrum', t + call, 0.3, note(b, deg, -1), 1)
      const answer = t + call + 0.35
      hitDrum(S, out, 'tumba', answer, 0.8 + call * 0.2)
      playInstrument(S, out, 'logdrum', answer, 0.3, note(b, 0, -1), 0.9)
      hitDrum(S, out, 'shout', answer, 0.75)
    }
    for (const [i, at] of [1.5, 1.95, 2.4].entries()) {
      hitDrum(S, out, 'tumba', t + at, 1)
      hitDrum(S, out, 'conga', t + at, 0.9)
      playInstrument(S, out, 'logdrum', t + at, 0.3, note(b, 0, -1), 1)
      if (i === 2) hitDrum(S, out, 'shout', t + at, 1)
    }
  },
  // A tumba slap and the low log drum.
  hit(S, out, t, b) {
    hitDrum(S, out, 'tumba', t, 1)
    playInstrument(S, out, 'logdrum', t, 0.15, note(b, 0, -1), 0.8)
  },
  // Every drum together and a "HEY!", the marimba running up the major key, the log drums on the triad.
  defeat(S, out, t, b) {
    const m = major(b)
    hitDrum(S, out, 'tumba', t, 1)
    hitDrum(S, out, 'conga', t, 1)
    hitDrum(S, out, 'shout', t, 1)
    run(S, out, 'marimba', t + 0.15, 0.06, 0.2, m, [0, 2, 4, 7, 9, 11, 14], 0, 0.9)
    for (const [i, deg] of [0, 2, 4].entries()) playInstrument(S, out, 'logdrum', t + 0.7 + i * 0.18, 0.3, note(m, deg, -1), 0.9)
    hitDrum(S, out, 'shout', t + 1.25, 0.8)
  },
  // The marimba up the key and a log drum on the octave.
  pickup(S, out, t, b) {
    run(S, out, 'marimba', t, 0.05, 0.12, b, [0, 2, 4, 7], 0, 1)
    playInstrument(S, out, 'logdrum', t + 0.2, 0.3, note(b, 7, -1), 0.8)
  },
  // Marimba over a log drum.
  star(S, out, t, b, deg, i) {
    playInstrument(S, out, 'marimba', t, 0.4, note(b, deg, 1), 0.9)
    playInstrument(S, out, 'logdrum', t, 0.3 + i * 0.1, note(b, deg, 0), 0.7)
  },
}

/** Level 9: the harbour pub band. Fiddle double stops, accordion, bodhrán and boots on the deck, the crew's shout, the ship's bell. */
const SHANTY: CueSet = {
  // A fiddle double stop on the fifth over the bodhrán and a stomp, then the accordion's chord and the crew's "ho!".
  tell(S, out, t, b) {
    chord(S, out, 'fiddle', t, b.beatS * 0.6, b, [4, 7], 1, 1.1)
    hitDrum(S, out, 'bodhran', t, 1)
    hitDrum(S, out, 'stomp', t, 0.9)
    chord(S, out, 'accordion', t + b.beatS, b.beatS * 1.2, b, [0, 2, 4], 0, 1.1)
    chord(S, out, 'fiddle', t + b.beatS, b.beatS, b, [0, 4], 1, 1)
    hitDrum(S, out, 'stomp', t + b.beatS, 1)
    hitDrum(S, out, 'shout', t + b.beatS, 0.5)
  },
  // The crew's "HEY!" and the boots, the fiddle jigging up in triplets, the accordion's chord on the second beat.
  frenzy(S, out, t, b) {
    const pulse = b.beatS / 3
    hitDrum(S, out, 'shout', t, 1)
    hitDrum(S, out, 'stomp', t, 1)
    hitDrum(S, out, 'bodhran', t, 1)
    run(S, out, 'fiddle', t, pulse, pulse * 0.9, b, [0, 2, 4, 7, 4, 7], 1, 0.9)
    chord(S, out, 'accordion', t + b.beatS, b.beatS, b, [0, 2, 4], 0, 1)
    hitDrum(S, out, 'stomp', t + b.beatS, 0.9)
  },
  // The jig: the bodhrán on every pulse, a boot on the one, the fiddle's triad skipping on top.
  lift(S, out, t, b) {
    const pulse = b.beatS / 3
    const jig = [0, 2, 4, 7, 4, 2]
    for (let p = 0; p < b.beats * 3; p++) {
      hitDrum(S, out, 'bodhran', t + p * pulse, p ? (p % 3 ? 0.2 : 0.35) : 0.9)
      if (p === 0) hitDrum(S, out, 'stomp', t, 0.8)
      if (p % 3 !== 1) playInstrument(S, out, 'fiddle', t + p * pulse, pulse * 0.8, note(b, jig[p % jig.length], 1), 0.2)
    }
  },
  // The gale: thunder, the accordion's bellows droning, the fiddle sawing a tremolo double stop, the crew shouting back.
  arrival(S, out, t, b) {
    hitDrum(S, out, 'thunder', t, 1)
    chord(S, out, 'accordion', t + 0.1, 2.6, b, [0, 4], -1, 0.7)
    for (let i = 0; i < 26; i++) chord(S, out, 'fiddle', t + 0.4 + i * 0.06, 0.05, b, i < 13 ? [2, 4] : [1, 4], 1, 0.4 + 0.015 * i)
    hitDrum(S, out, 'shout', t + 2.1, 1)
    hitDrum(S, out, 'stomp', t + 2.1, 1)
  },
  // The bodhrán and a boot on the deck.
  hit(S, out, t) {
    hitDrum(S, out, 'bodhran', t, 1)
    hitDrum(S, out, 'stomp', t, 0.7)
  },
  // Three strokes of the ship's bell, the crew's cheer, the accordion and fiddle on the major chord.
  defeat(S, out, t, b) {
    const m = major(b)
    for (const at of [0, 0.3, 0.6]) playInstrument(S, out, 'bell', t + at, 0.5, note(m, 0, 1), 0.9)
    hitDrum(S, out, 'shout', t + 0.9, 1)
    hitDrum(S, out, 'shout', t + 1.05, 0.9)
    hitDrum(S, out, 'stomp', t + 0.9, 1)
    chord(S, out, 'accordion', t + 0.9, 1.8, m, [0, 2, 4], 0, 1.1)
    chord(S, out, 'fiddle', t + 0.9, 1.6, m, [4, 7], 1, 1)
  },
  // The harp up the key and the fiddle on the octave.
  pickup(S, out, t, b) {
    run(S, out, 'harp', t, 0.05, 0.15, b, [0, 2, 4, 7], 1, 1)
    playInstrument(S, out, 'fiddle', t + 0.2, 0.3, note(b, 7, 1), 0.6)
  },
  // Harp under the fiddle.
  star(S, out, t, b, deg, i) {
    playInstrument(S, out, 'harp', t, 0.5, note(b, deg, 1), 0.9)
    playInstrument(S, out, 'fiddle', t + 0.03, 0.25 + i * 0.25, note(b, deg, 1), 0.55)
  },
}

/** Level 10: the lullaby. The heartbeat, the cursed music box a hair out of tune, rail clanks, drips, the drone. */
const LULLABY: CueSet = {
  // A heartbeat, the music box's fifth then its tonic a hair flat, a drip, a rail clank on the second beat.
  tell(S, out, t, b) {
    hitDrum(S, out, 'heartbeat', t, 1)
    playInstrument(S, out, 'musicbox', t, b.beatS * 0.6, note(b, 4, 1), 0.9)
    playInstrument(S, out, 'musicbox', t + b.beatS, b.beatS, note(b, 0, 1) - 0.3, 0.9)
    hitDrum(S, out, 'heartbeat', t + b.beatS, 0.9)
    hitDrum(S, out, 'anvil', t + b.beatS, 0.35)
    hitDrum(S, out, 'drip', t + b.beatS * 1.6, 0.8)
  },
  // The heartbeat doubling, the strings in tremolo on a minor second, the music box detuning above: fear, not a party.
  frenzy(S, out, t, b) {
    for (let i = 0; i < 4; i++) hitDrum(S, out, 'heartbeat', t + i * b.beatS / 2, 1)
    for (let i = 0; i < 20; i++) chord(S, out, 'strings', t + i * 0.05, 0.05, b, [0, 1], 0, 0.6 + 0.02 * i)
    playInstrument(S, out, 'musicbox', t + b.beatS, b.beatS, note(b, 7, 1) - 0.4, 0.9)
    hitDrum(S, out, 'tomlo', t + b.beatS, 1)
  },
  // The racing heartbeat on the 4 + 3 limp, the strings' tremolo under it, one drip.
  lift(S, out, t, b) {
    for (let i = 0; i < b.beats; i++) {
      if (i % 2 === 0 || i === b.beats - 1) hitDrum(S, out, 'heartbeat', t + i * b.beatS, i === 0 ? 1 : 0.45)
      for (let k = 0; k < 4; k++) playInstrument(S, out, 'strings', t + (i + k / 4) * b.beatS, b.beatS / 5, note(b, 0, 0), 0.15)
    }
    hitDrum(S, out, 'drip', t + 3.5 * b.beatS, 0.6)
  },
  // The band arrives late: the drone, a pounding low tom and anvil rail, the ghost choir's wail, the music box detuned.
  arrival(S, out, t, b) {
    playInstrument(S, out, 'drone', t, 3, note(b, 0, -2), 1)
    for (let i = 0; i < 6; i++) {
      hitDrum(S, out, 'tomlo', t + 0.2 + i * 0.3, 0.7 + i * 0.05)
      if (i % 2) hitDrum(S, out, 'anvil', t + 0.2 + i * 0.3, 0.45)
    }
    playInstrument(S, out, 'choir', t + 0.8, 1.8, note(b, 4, 0), 0.8)
    playInstrument(S, out, 'choir', t + 1.1, 1.5, note(b, 4, 0) + 1, 0.6)
    playInstrument(S, out, 'musicbox', t + 2.2, 0.6, note(b, 0, 1) + 0.45, 0.8)
  },
  // A low tom and a rail clank.
  hit(S, out, t) {
    hitDrum(S, out, 'tomlo', t, 1)
    hitDrum(S, out, 'anvil', t, 0.35)
  },
  // The music box winding down, each note flatter and slower, onto a major chord; one heartbeat, then one drip.
  defeat(S, out, t, b) {
    const m = major(b)
    hitDrum(S, out, 'tomlo', t, 1)
    hitDrum(S, out, 'heartbeat', t, 1)
    for (const [i, deg] of [9, 7, 4, 2].entries()) playInstrument(S, out, 'musicbox', t + 0.1 + i * (0.16 + 0.04 * i), 0.3, note(m, deg, 1) - 0.08 * i, 0.9)
    chord(S, out, 'musicbox', t + 1.1, 1.2, m, [0, 2, 4], 1, 1)
    playInstrument(S, out, 'drone', t, 2.4, note(m, 0, -2), 0.8)
    hitDrum(S, out, 'drip', t + 2.4, 0.9)
  },
  // The music box up the key and a drip.
  pickup(S, out, t, b) {
    run(S, out, 'musicbox', t, 0.06, 0.12, b, [0, 2, 4, 7], 1, 1)
    hitDrum(S, out, 'drip', t + 0.3, 0.9)
  },
  // The music box, a hair out of tune, over a drip.
  star(S, out, t, b, deg, i) {
    playInstrument(S, out, 'musicbox', t, 0.4 + i * 0.3, note(b, deg, 1) - 0.1 * i, 0.9)
    hitDrum(S, out, 'drip', t + 0.08, 0.5)
  },
}

export const CUE_SETS: Record<CueVoice, CueSet> = {
  fanfare: FANFARE,
  standoff: STANDOFF,
  dub: DUB,
  waltz: WALTZ,
  forge: FORGE,
  aerobics: AEROBICS,
  noir: NOIR,
  ensemble: ENSEMBLE,
  shanty: SHANTY,
  lullaby: LULLABY,
}
