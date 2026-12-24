import type { Band, CueSet } from '@/audio/arcade/cues'

/** A bullwhip: the swish, then the crack. */
function whip(noise: Band['noise'], at: number, vel: number) {
  noise(at, { type: 'bandpass', f: 1400, q: 0.8, a: 0.03, tau: 0.03, peak: 0.25 * vel })
  noise(at + 0.07, { type: 'highpass', f: 2600, q: 0.7, a: 0.0005, tau: 0.012, peak: 1.1 * vel })
}

/** Level 2: the standoff. Twang, castanets, a whip, a mariachi trumpet pair, the tolling bell and the whistle; dry. */
export const cues: CueSet = {
  // The twang's low fifth under a castanet roll, then the i chord strummed and a whip crack.
  tell({ hit, play, noise }, b) {
    hit('castanet', 0, 1)
    play('twang', 0, b.beatS * 0.6, 4, -1, 1)
    for (const [i, deg] of [0, 2, 4, 7].entries()) play('twang', b.beatS + i * 0.012, b.beatS * 1.2, deg, -1, 0.75)
    hit('block', b.beatS, 0.9)
    whip(noise, b.beatS - 0.07, 0.9)
  },
  // The mariachi pair in thirds on a swung pickup into the beat, castanets, a whip on the second.
  frenzy({ hit, play, noise }, b) {
    const swung = b.beatS * 2 / 3
    hit('castanet', 0, 1)
    hit('kick', 0, 0.9)
    for (const [at, low, d] of [[0, 2, swung * 0.8], [swung, 4, b.beatS * 0.3], [b.beatS, 7, b.beatS * 1.1]] as const) {
      play('trumpet', at, d, low, 0, 0.75)
      play('trumpet', at, d, low + 2, 0, 0.6)
    }
    whip(noise, b.beatS - 0.07, 1)
    hit('kick', b.beatS, 0.8)
    hit('castanet', b.beatS, 0.7)
  },
  // The whip, the trumpets' thirds climbing to the major over castanets, the twang strummed under them.
  showstopper({ hit, major, noise }, b) {
    const m = major()
    whip(noise, 0, 1)
    for (const [i, deg] of [0, 2, 4].entries()) {
      hit('castanet', i * b.beatS / 2, 1)
      m.play('trumpet', i * b.beatS / 2, b.beatS * (i < 2 ? 0.4 : 1.3), [deg, deg + 2], 0, 1.2)
    }
    m.run('twang', b.beatS, 0.015, 1, [0, 2, 4, 7], -1, 0.9)
  },
  // The gallop: a block on each beat and its swung upbeat, castanets on two and four, the twang walking the triad.
  lift({ hit, play }, b) {
    const arp = [0, 4, 7, 4]
    for (let i = 0; i < b.beats; i++) {
      const at = i * b.beatS
      hit('block', at, 0.8)
      hit('block', at + b.beatS * 2 / 3, 0.45)
      if (i % 2) hit('castanet', at, 0.6)
      play('twang', at, b.beatS * 0.5, arp[i % arp.length], -1, 0.5)
    }
  },
  // The standoff: a tolling bell, a rattlesnake shaker, the whistle falling from the fifth.
  arrival({ hit, play }) {
    for (const at of [0, 1.05, 2.1]) play('bell', at, 0.6, 0, -1, 0.9)
    for (let i = 0; i < 22; i++) hit('shaker', 0.3 + i * 0.03, 0.35 + 0.25 * Math.sin(i * 0.6) ** 2)
    play('whistle', 0.55, 0.7, 4, 1, 0.8)
    play('whistle', 1.35, 1.1, 0, 1, 0.7)
  },
  // A block knock and the twang's low root.
  hit({ hit, play, noise }) {
    hit('block', 0, 1)
    play('twang', 0, 0.08, 0, -1, 0.9)
    noise(0, { type: 'highpass', f: 3000, q: 0.7, a: 0.0005, tau: 0.008, peak: 0.5 })
  },
  // A whip crack, the twang's major chord left ringing, the trumpet pair on the third and fifth, the bell tolling it out.
  defeat({ hit, major, noise }) {
    const m = major()
    whip(noise, 0, 1.1)
    hit('kick', 0.07, 1)
    for (const [i, deg] of [0, 2, 4, 7].entries()) m.play('twang', 0.07 + i * 0.015, 2.2, deg, -1, 0.8)
    m.play('trumpet', 0.3, 1.1, 2, 0, 0.7)
    m.play('trumpet', 0.3, 1.1, 4, 0, 0.6)
    m.play('bell', 1.5, 0.6, 0, 0, 0.7)
  },
  // The twang up the key and the whistle on the octave.
  pickup({ play, run }) {
    run('twang', 0, 0.06, 0.12, [0, 2, 4, 7], 0, 1)
    play('whistle', 0.24, 0.35, 7, 1, 0.7)
  },
  // A twang pluck under the whistle.
  star({ play }, deg, i) {
    play('twang', 0, 0.4, deg, 0, 0.9)
    play('whistle', 0.02, 0.3 + i * 0.25, deg, 1, 0.55)
  },
}
