import type { CueSet } from '@/audio/arcade/cues'

/** Level 7: the noir club. Muted trumpet, a Rhodes minor ninth, a crushed kit, the turntable, vinyl. */
export const cues: CueSet = {
  // The muted trumpet on the fifth with a rimshot, then the Rhodes' minor ninth on the kick, under the record's crackle.
  tell({ hit, play }, b) {
    play('vinyl', 0, b.beatS * 2 + 0.6, 0, 0, 0.7)
    play('mutetrumpet', 0, b.beatS * 0.7, 4, 0, 0.9)
    hit('rim', 0, 0.9)
    play('epiano', b.beatS, b.beatS * 1.2, [0, 2, 4, 6, 8], -1, 1.3)
    hit('kick', b.beatS, 1)
    play('mutetrumpet', b.beatS, b.beatS * 0.9, 2, 0, 0.8)
  },
  // A scratch into the break, the Rhodes chord twice, the trumpet held over the snare.
  frenzy({ hit, play }, b) {
    hit('scratch', 0, 1)
    hit('kick', 0, 1)
    play('epiano', 0, b.beatS * 0.5, [0, 2, 4, 6, 8], -1, 1.2)
    play('epiano', b.beatS, b.beatS * 1.2, [0, 2, 4, 6, 8], -1, 1.2)
    hit('snare', b.beatS, 0.9)
    play('mutetrumpet', b.beatS, b.beatS * 1.3, 7, 0, 0.9)
    hit('glitch', b.beatS * 1.75, 0.6)
  },
  // The needle dragged back, the Rhodes' ninth, the trumpet falling off the top over the snare.
  showstopper({ hit, play, run }, b) {
    hit('scratch', 0, 1)
    hit('kick', 0, 1)
    play('epiano', b.beatS / 2, b.beatS * 1.5, [0, 2, 4, 6, 8], -1, 1.4)
    run('mutetrumpet', b.beatS / 2, b.beatS / 4, b.beatS / 3, [8, 7, 4, 2], 0, 1)
    hit('snare', b.beatS, 1)
  },
  // The dusty break swung: hats on the lazy sixteenths, rims on two and four, the upright walking.
  lift({ hit, play }, b) {
    const step = b.beatS / 4
    const walk = [0, 2, 4, 5]
    for (let i = 0; i < b.beats * 4; i++) hit('hat', i * step + (i % 2 ? step * 0.2 : 0), i % 2 ? 0.35 : 0.6)
    for (let i = 0; i < b.beats; i++) {
      play('upright', i * b.beatS, b.beatS * 0.8, walk[i % walk.length], -2, 0.6)
      if (i % 2) hit('rim', i * b.beatS, 0.6)
    }
  },
  // A scratch, the upright's low root, the trumpet's phrase falling over the record, a glitch to cut it.
  arrival({ hit, play }) {
    hit('scratch', 0, 1)
    hit('kick', 0, 1)
    play('vinyl', 0, 3, 0, 0, 0.9)
    play('upright', 0, 1.6, 0, -2, 1)
    for (const [at, deg, d] of [[0.3, 4, 0.5], [0.85, 3, 0.5], [1.4, 1, 1.1]] as const) play('mutetrumpet', at, d, deg, 0, 0.85)
    hit('glitch', 2.6, 0.8)
  },
  // A rimshot on the kick with a glitch.
  hit({ hit }) {
    hit('rim', 0, 1)
    hit('kick', 0, 0.6)
    hit('glitch', 0, 0.35)
  },
  // A scratch, the Rhodes' major ninth, the trumpet on the third, the vibes running up.
  defeat({ hit, play, major }) {
    const m = major()
    hit('scratch', 0, 1)
    hit('kick', 0, 1)
    m.play('epiano', 0.15, 2, [0, 2, 4, 6, 8], -1, 1.4)
    m.play('mutetrumpet', 0.3, 1.4, 2, 0, 0.8)
    m.run('vibes', 0.6, 0.07, 0.2, [0, 2, 4, 6, 7, 9], 0, 0.8)
    play('vinyl', 0, 2.6, 0, 0, 0.7)
  },
  // The vibes up the key, the Rhodes on the octave.
  pickup({ play, run }) {
    run('vibes', 0, 0.06, 0.15, [0, 2, 4, 7], 0, 1)
    play('epiano', 0.24, 0.4, 7, 0, 0.7)
  },
  // Vibes over the Rhodes.
  star({ play }, deg, i) {
    play('vibes', 0, 0.4 + i * 0.2, deg, 0, 0.9)
    play('epiano', 0, 0.4 + i * 0.3, deg, -1, 0.6)
  },
}
