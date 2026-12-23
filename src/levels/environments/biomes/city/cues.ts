import type { AmbienceKit } from '@/audio/arcade/ambience'
import type { CueSet } from '@/audio/arcade/cues'

/** Level 7: the noir club. Muted trumpet, a Rhodes minor ninth, a crushed kit, the turntable, vinyl. */
export const cues = (kit: AmbienceKit): CueSet => {
  const { chord, run, major, hitDrum } = kit
  return {
    // The muted trumpet on the fifth with a rimshot, then the Rhodes' minor ninth on the kick, under the record's crackle.
    tell(S, out, t, b) {
      chord(S, out, 'vinyl', t, b.beatS * 2 + 0.6, b, [0], 0, 0.7)
      chord(S, out, 'mutetrumpet', t, b.beatS * 0.7, b, [4], 0, 0.9)
      hitDrum(S, out, 'rim', t, 0.9)
      chord(S, out, 'epiano', t + b.beatS, b.beatS * 1.2, b, [0, 2, 4, 6, 8], -1, 1.3)
      hitDrum(S, out, 'kick', t + b.beatS, 1)
      chord(S, out, 'mutetrumpet', t + b.beatS, b.beatS * 0.9, b, [2], 0, 0.8)
    },
    // A scratch into the break, the Rhodes chord twice, the trumpet held over the snare.
    frenzy(S, out, t, b) {
      hitDrum(S, out, 'scratch', t, 1)
      hitDrum(S, out, 'kick', t, 1)
      chord(S, out, 'epiano', t, b.beatS * 0.5, b, [0, 2, 4, 6, 8], -1, 1.2)
      chord(S, out, 'epiano', t + b.beatS, b.beatS * 1.2, b, [0, 2, 4, 6, 8], -1, 1.2)
      hitDrum(S, out, 'snare', t + b.beatS, 0.9)
      chord(S, out, 'mutetrumpet', t + b.beatS, b.beatS * 1.3, b, [7], 0, 0.9)
      hitDrum(S, out, 'glitch', t + b.beatS * 1.75, 0.6)
    },
    // The needle dragged back, the Rhodes' ninth, the trumpet falling off the top over the snare.
    showstopper(S, out, t, b) {
      hitDrum(S, out, 'scratch', t, 1)
      hitDrum(S, out, 'kick', t, 1)
      chord(S, out, 'epiano', t + b.beatS / 2, b.beatS * 1.5, b, [0, 2, 4, 6, 8], -1, 1.4)
      run(S, out, 'mutetrumpet', t + b.beatS / 2, b.beatS / 4, b.beatS / 3, b, [8, 7, 4, 2], 0, 1)
      hitDrum(S, out, 'snare', t + b.beatS, 1)
    },
    // The dusty break swung: hats on the lazy sixteenths, rims on two and four, the upright walking.
    lift(S, out, t, b) {
      const step = b.beatS / 4
      const walk = [0, 2, 4, 5]
      for (let i = 0; i < b.beats * 4; i++) hitDrum(S, out, 'hat', t + i * step + (i % 2 ? step * 0.2 : 0), i % 2 ? 0.35 : 0.6)
      for (let i = 0; i < b.beats; i++) {
        chord(S, out, 'upright', t + i * b.beatS, b.beatS * 0.8, b, [walk[i % walk.length]], -2, 0.6)
        if (i % 2) hitDrum(S, out, 'rim', t + i * b.beatS, 0.6)
      }
    },
    // A scratch, the upright's low root, the trumpet's phrase falling over the record, a glitch to cut it.
    arrival(S, out, t, b) {
      hitDrum(S, out, 'scratch', t, 1)
      hitDrum(S, out, 'kick', t, 1)
      chord(S, out, 'vinyl', t, 3, b, [0], 0, 0.9)
      chord(S, out, 'upright', t, 1.6, b, [0], -2, 1)
      for (const [at, deg, d] of [[0.3, 4, 0.5], [0.85, 3, 0.5], [1.4, 1, 1.1]] as const) chord(S, out, 'mutetrumpet', t + at, d, b, [deg], 0, 0.85)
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
      chord(S, out, 'mutetrumpet', t + 0.3, 1.4, m, [2], 0, 0.8)
      run(S, out, 'vibes', t + 0.6, 0.07, 0.2, m, [0, 2, 4, 6, 7, 9], 0, 0.8)
      chord(S, out, 'vinyl', t, 2.6, b, [0], 0, 0.7)
    },
    // The vibes up the key, the Rhodes on the octave.
    pickup(S, out, t, b) {
      run(S, out, 'vibes', t, 0.06, 0.15, b, [0, 2, 4, 7], 0, 1)
      chord(S, out, 'epiano', t + 0.24, 0.4, b, [7], 0, 0.7)
    },
    // Vibes over the Rhodes.
    star(S, out, t, b, deg, i) {
      chord(S, out, 'vibes', t, 0.4 + i * 0.2, b, [deg], 0, 0.9)
      chord(S, out, 'epiano', t, 0.4 + i * 0.3, b, [deg], -1, 0.6)
    },
  }
}
