import type { AmbienceKit } from '@/audio/arcade/ambience'
import type { CueSet } from '@/audio/arcade/cues'

/** Level 6: the aerobics class. Synth brass, 909 claps, cowbell, synth toms, the slap bass, the vocoder's "one more!". */
export const cues = (kit: AmbienceKit): CueSet => {
  const { chord, run, note, major, hitDrum, playInstrument, DOMINANT } = kit
  return {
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
    // The toms' fill down, then the synth brass and the cowbell on the gate.
    showstopper(S, out, t, b) {
      for (const [i, tom] of ['syntomhi', 'syntomhi', 'syntommid', 'syntomlo'].entries()) hitDrum(S, out, tom, t + (i * b.beatS) / 4, 1)
      for (const at of [b.beatS, b.beatS * 1.5]) {
        chord(S, out, 'synbrass', t + at, b.beatS * 0.4, major(b), [0, 2, 4, 7], 0, 1.3)
        hitDrum(S, out, 'gatesnare', t + at, 1)
        hitDrum(S, out, 'cowbell', t + at, 0.7)
      }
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
}
