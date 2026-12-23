import type { AmbienceKit } from '@/audio/arcade/ambience'
import type { CueSet } from '@/audio/arcade/cues'
import type { BakeSpec } from '@/audio/arcade/recipes'
import type { SynthCore } from '@/audio/scrim/synth'

/** Level 5: the forge. Drop-C power chords, anvils, a big kick, the choir, steam. */
export const cues = (kit: AmbienceKit): CueSet => {
  const { chord, run, major, hitDrum, noise } = kit
  /** A steam valve venting. */
  function steam(S: SynthCore, out: AudioNode, t: number, tau: number, vel: number) {
    noise(S, out, t, { type: 'highpass', f: 4200, q: 0.5, a: 0.02, tau, peak: 0.35 * vel })
  }
  /** The whole forge at once: the choir and the power chord on `root`, the big kick, a crash, the anvil. */
  function drop(S: SynthCore, out: AudioNode, t: number, b: BakeSpec, root: number) {
    chord(S, out, 'choir', t, b.beatS * 1.6, b, [root, root + 2, root + 4], 0, 1.2)
    chord(S, out, 'distguitar', t, b.beatS * 1.4, b, [root, root + 4, root + 7], -2, 1.2)
    hitDrum(S, out, 'bigkick', t, 1)
    hitDrum(S, out, 'crash', t, 0.7)
    hitDrum(S, out, 'anvil', t, 0.8)
  }
  return {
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
      drop(S, out, t + b.beatS, b, 0)
    },
    // Two slams: the drop a fourth up, then home, one anvil between.
    showstopper(S, out, t, b) {
      drop(S, out, t, b, 3)
      hitDrum(S, out, 'anvil', t + b.beatS / 2, 0.8)
      drop(S, out, t + b.beatS, b, 0)
    },
    // The machine grid: a muted chug on every sixteenth, the anvil on the backbeat.
    lift(S, out, t, b) {
      const step = b.beatS / 4
      for (let i = 0; i < b.beats * 4; i++) chord(S, out, 'distguitar', t + i * step, step * 0.5, b, [0], -2, i % 4 ? 0.45 : 0.8)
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
      chord(S, out, 'choir', t, 0.4 + i * 0.35, b, [deg], 0, 0.9)
      hitDrum(S, out, 'anvil', t, 0.4 + i * 0.2)
    },
  }
}
