import type { CueSet } from '@/audio/arcade/cues'

/** Level 9: the harbour pub band. Fiddle double stops, accordion, bodhrán and boots on the deck, the crew's shout, the ship's bell. */
export const cues: CueSet = {
  // A fiddle double stop on the fifth over the bodhrán and a stomp, then the accordion's chord and the crew's "ho!".
  tell({ hit, play }, b) {
    play('fiddle', 0, b.beatS * 0.6, [4, 7], 1, 1.1)
    hit('bodhran', 0, 1)
    hit('stomp', 0, 0.9)
    play('accordion', b.beatS, b.beatS * 1.2, [0, 2, 4], 0, 1.1)
    play('fiddle', b.beatS, b.beatS, [0, 4], 1, 1)
    hit('stomp', b.beatS, 1)
    hit('shout', b.beatS, 0.5)
  },
  // The crew's "HEY!" and the boots, the fiddle jigging up in triplets, the accordion's chord on the second beat.
  frenzy({ hit, play, run }, b) {
    const pulse = b.beatS / 3
    hit('shout', 0, 1)
    hit('stomp', 0, 1)
    hit('bodhran', 0, 1)
    run('fiddle', 0, pulse, pulse * 0.9, [0, 2, 4, 7, 4, 7], 1, 0.9)
    play('accordion', b.beatS, b.beatS, [0, 2, 4], 0, 1)
    hit('stomp', b.beatS, 0.9)
  },
  // The harp swept up into the crash, the horns' open fifth over the hold and the ship's bell.
  showstopper({ hit, play, major }, b) {
    major().run('harp', 0, b.beatS / 8, 0.4, [0, 2, 4, 5, 7, 9, 11, 14], 0, 1)
    hit('crash', b.beatS, 0.8)
    hit('kick', b.beatS, 1)
    major().play('horn', b.beatS, b.beatS * 1.5, [0, 4, 7], 0, 1.4)
    play('bell', b.beatS, b.beatS, 0, 1, 0.8)
  },
  // The jig: the bodhrán on every pulse, a boot on the one, the fiddle's triad skipping on top.
  lift({ hit, play }, b) {
    const pulse = b.beatS / 3
    const jig = [0, 2, 4, 7, 4, 2]
    for (let p = 0; p < b.beats * 3; p++) {
      hit('bodhran', p * pulse, p ? (p % 3 ? 0.2 : 0.35) : 0.9)
      if (p === 0) hit('stomp', 0, 0.8)
      if (p % 3 !== 1) play('fiddle', p * pulse, pulse * 0.8, jig[p % jig.length], 1, 0.2)
    }
  },
  // The gale: thunder, the accordion's bellows droning, the fiddle sawing a tremolo double stop, the crew shouting back.
  arrival({ hit, play }) {
    hit('thunder', 0, 1)
    play('accordion', 0.1, 2.6, [0, 4], -1, 0.7)
    for (let i = 0; i < 26; i++) play('fiddle', 0.4 + i * 0.06, 0.05, i < 13 ? [2, 4] : [1, 4], 1, 0.4 + 0.015 * i)
    hit('shout', 2.1, 1)
    hit('stomp', 2.1, 1)
  },
  // The bodhrán and a boot on the deck.
  hit({ hit }) {
    hit('bodhran', 0, 1)
    hit('stomp', 0, 0.7)
  },
  // Three strokes of the ship's bell, the crew's cheer, the accordion and fiddle on the major chord.
  defeat({ hit, major }) {
    const m = major()
    for (const at of [0, 0.3, 0.6]) m.play('bell', at, 0.5, 0, 1, 0.9)
    hit('shout', 0.9, 1)
    hit('shout', 1.05, 0.9)
    hit('stomp', 0.9, 1)
    m.play('accordion', 0.9, 1.8, [0, 2, 4], 0, 1.1)
    m.play('fiddle', 0.9, 1.6, [4, 7], 1, 1)
  },
  // The harp up the key and the fiddle on the octave.
  pickup({ play, run }) {
    run('harp', 0, 0.05, 0.15, [0, 2, 4, 7], 1, 1)
    play('fiddle', 0.2, 0.3, 7, 1, 0.6)
  },
  // Harp under the fiddle.
  star({ play }, deg, i) {
    play('harp', 0, 0.5, deg, 1, 0.9)
    play('fiddle', 0.03, 0.25 + i * 0.25, deg, 1, 0.55)
  },
}
