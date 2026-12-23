import type { AmbienceKit } from '@/audio/arcade/ambience'
import type { CueSet } from '@/audio/arcade/cues'

/** Level 9: the harbour pub band. Fiddle double stops, accordion, bodhrán and boots on the deck, the crew's shout, the ship's bell. */
export const cues = (kit: AmbienceKit): CueSet => {
  const { chord, run, note, major, hitDrum, playInstrument } = kit
  return {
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
    // The harp swept up into the crash, the horns' open fifth over the hold and the ship's bell.
    showstopper(S, out, t, b) {
      run(S, out, 'harp', t, b.beatS / 8, 0.4, major(b), [0, 2, 4, 5, 7, 9, 11, 14], 0, 1)
      hitDrum(S, out, 'crash', t + b.beatS, 0.8)
      hitDrum(S, out, 'kick', t + b.beatS, 1)
      chord(S, out, 'horn', t + b.beatS, b.beatS * 1.5, major(b), [0, 4, 7], 0, 1.4)
      playInstrument(S, out, 'bell', t + b.beatS, b.beatS, note(b, 0, 1), 0.8)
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
}
