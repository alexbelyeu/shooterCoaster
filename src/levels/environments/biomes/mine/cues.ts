import type { AmbienceKit } from '@/audio/arcade/ambience'
import type { CueSet } from '@/audio/arcade/cues'
import type { BakeSpec } from '@/audio/arcade/recipes'
import type { SynthCore } from '@/audio/scrim/synth'

/** Level 10: the lullaby. The heartbeat, the cursed music box a hair out of tune, rail clanks, drips, the drone. */
export const cues = (kit: AmbienceKit): CueSet => {
  const { chord, run, note, major, hitDrum, playInstrument } = kit
  /** The music box running down: each note later still and further out of tune. */
  function unwind(S: SynthCore, out: AudioNode, t: number, b: BakeSpec) {
    for (const [i, deg] of [9, 7, 4, 2].entries()) playInstrument(S, out, 'musicbox', t + 0.1 + i * (0.16 + 0.04 * i), 0.3, note(b, deg, 1) - 0.08 * i, 0.9)
  }
  return {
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
    // The heart stops, the choir's low minor chord, the music box running down over it (the defeat's fall, unresolved).
    showstopper(S, out, t, b) {
      chord(S, out, 'choir', t, 2.4, b, [0, 2, 4], -1, 0.8)
      unwind(S, out, t, b)
    },
    // The racing heartbeat on the 4 + 3 limp, the strings' tremolo under it, one drip.
    lift(S, out, t, b) {
      for (let i = 0; i < b.beats; i++) {
        if (i % 2 === 0 || i === b.beats - 1) hitDrum(S, out, 'heartbeat', t + i * b.beatS, i ? 0.45 : 1)
        for (let k = 0; k < 4; k++) chord(S, out, 'strings', t + (i + k / 4) * b.beatS, b.beatS / 5, b, [0], 0, 0.15)
      }
      hitDrum(S, out, 'drip', t + 3.5 * b.beatS, 0.6)
    },
    // The band arrives late: the drone, a pounding low tom and anvil rail, the ghost choir's wail, the music box detuned.
    arrival(S, out, t, b) {
      chord(S, out, 'drone', t, 3, b, [0], -2, 1)
      for (let i = 0; i < 6; i++) {
        hitDrum(S, out, 'tomlo', t + 0.2 + i * 0.3, 0.7 + i * 0.05)
        if (i % 2) hitDrum(S, out, 'anvil', t + 0.2 + i * 0.3, 0.45)
      }
      chord(S, out, 'choir', t + 0.8, 1.8, b, [4], 0, 0.8)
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
      unwind(S, out, t, m)
      chord(S, out, 'musicbox', t + 1.1, 1.2, m, [0, 2, 4], 1, 1)
      chord(S, out, 'drone', t, 2.4, m, [0], -2, 0.8)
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
}
