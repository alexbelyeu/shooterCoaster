import type { AmbienceKit } from '@/audio/arcade/ambience'
import type { CueSet } from '@/audio/arcade/cues'
import type { SynthCore } from '@/audio/scrim/synth'

/** Level 2: the standoff. Twang, castanets, a whip, a mariachi trumpet pair, the tolling bell and the whistle; dry. */
export const cues = (kit: AmbienceKit): CueSet => {
  const { run, major, hitDrum, noise, chord } = kit
  /** A bullwhip: the swish, then the crack. */
  function whip(S: SynthCore, out: AudioNode, t: number, vel: number) {
    noise(S, out, t, { type: 'bandpass', f: 1400, q: 0.8, a: 0.03, tau: 0.03, peak: 0.25 * vel })
    noise(S, out, t + 0.07, { type: 'highpass', f: 2600, q: 0.7, a: 0.0005, tau: 0.012, peak: 1.1 * vel })
  }
  return {
    // The twang's low fifth under a castanet roll, then the i chord strummed and a whip crack.
    tell(S, out, t, b) {
      hitDrum(S, out, 'castanet', t, 1)
      chord(S, out, 'twang', t, b.beatS * 0.6, b, [4], -1, 1)
      for (const [i, deg] of [0, 2, 4, 7].entries()) chord(S, out, 'twang', t + b.beatS + i * 0.012, b.beatS * 1.2, b, [deg], -1, 0.75)
      hitDrum(S, out, 'block', t + b.beatS, 0.9)
      whip(S, out, t + b.beatS - 0.07, 0.9)
    },
    // The mariachi pair in thirds on a swung pickup into the beat, castanets, a whip on the second.
    frenzy(S, out, t, b) {
      const swung = b.beatS * 2 / 3
      hitDrum(S, out, 'castanet', t, 1)
      hitDrum(S, out, 'kick', t, 0.9)
      for (const [at, low, d] of [[t, 2, swung * 0.8], [t + swung, 4, b.beatS * 0.3], [t + b.beatS, 7, b.beatS * 1.1]] as const) {
        chord(S, out, 'trumpet', at, d, b, [low], 0, 0.75)
        chord(S, out, 'trumpet', at, d, b, [low + 2], 0, 0.6)
      }
      whip(S, out, t + b.beatS - 0.07, 1)
      hitDrum(S, out, 'kick', t + b.beatS, 0.8)
      hitDrum(S, out, 'castanet', t + b.beatS, 0.7)
    },
    // The whip, the trumpets' thirds climbing to the major over castanets, the twang strummed under them.
    showstopper(S, out, t, b) {
      const m = major(b)
      whip(S, out, t, 1)
      for (const [i, deg] of [0, 2, 4].entries()) {
        hitDrum(S, out, 'castanet', t + i * b.beatS / 2, 1)
        chord(S, out, 'trumpet', t + i * b.beatS / 2, b.beatS * (i < 2 ? 0.4 : 1.3), m, [deg, deg + 2], 0, 1.2)
      }
      run(S, out, 'twang', t + b.beatS, 0.015, 1, m, [0, 2, 4, 7], -1, 0.9)
    },
    // The gallop: a block on each beat and its swung upbeat, castanets on two and four, the twang walking the triad.
    lift(S, out, t, b) {
      const arp = [0, 4, 7, 4]
      for (let i = 0; i < b.beats; i++) {
        const at = t + i * b.beatS
        hitDrum(S, out, 'block', at, 0.8)
        hitDrum(S, out, 'block', at + b.beatS * 2 / 3, 0.45)
        if (i % 2) hitDrum(S, out, 'castanet', at, 0.6)
        chord(S, out, 'twang', at, b.beatS * 0.5, b, [arp[i % arp.length]], -1, 0.5)
      }
    },
    // The standoff: a tolling bell, a rattlesnake shaker, the whistle falling from the fifth.
    arrival(S, out, t, b) {
      for (const at of [0, 1.05, 2.1]) chord(S, out, 'bell', t + at, 0.6, b, [0], -1, 0.9)
      for (let i = 0; i < 22; i++) hitDrum(S, out, 'shaker', t + 0.3 + i * 0.03, 0.35 + 0.25 * Math.sin(i * 0.6) ** 2)
      chord(S, out, 'whistle', t + 0.55, 0.7, b, [4], 1, 0.8)
      chord(S, out, 'whistle', t + 1.35, 1.1, b, [0], 1, 0.7)
    },
    // A block knock and the twang's low root.
    hit(S, out, t, b) {
      hitDrum(S, out, 'block', t, 1)
      chord(S, out, 'twang', t, 0.08, b, [0], -1, 0.9)
      noise(S, out, t, { type: 'highpass', f: 3000, q: 0.7, a: 0.0005, tau: 0.008, peak: 0.5 })
    },
    // A whip crack, the twang's major chord left ringing, the trumpet pair on the third and fifth, the bell tolling it out.
    defeat(S, out, t, b) {
      const m = major(b)
      whip(S, out, t, 1.1)
      hitDrum(S, out, 'kick', t + 0.07, 1)
      for (const [i, deg] of [0, 2, 4, 7].entries()) chord(S, out, 'twang', t + 0.07 + i * 0.015, 2.2, m, [deg], -1, 0.8)
      chord(S, out, 'trumpet', t + 0.3, 1.1, m, [2], 0, 0.7)
      chord(S, out, 'trumpet', t + 0.3, 1.1, m, [4], 0, 0.6)
      chord(S, out, 'bell', t + 1.5, 0.6, m, [0], 0, 0.7)
    },
    // The twang up the key and the whistle on the octave.
    pickup(S, out, t, b) {
      run(S, out, 'twang', t, 0.06, 0.12, b, [0, 2, 4, 7], 0, 1)
      chord(S, out, 'whistle', t + 0.24, 0.35, b, [7], 1, 0.7)
    },
    // A twang pluck under the whistle.
    star(S, out, t, b, deg, i) {
      chord(S, out, 'twang', t, 0.4, b, [deg], 0, 0.9)
      chord(S, out, 'whistle', t + 0.02, 0.3 + i * 0.25, b, [deg], 1, 0.55)
    },
  }
}
