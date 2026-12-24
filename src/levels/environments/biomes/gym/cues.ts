import type { CueSet } from '@/audio/arcade/cues'

/** Level 6: the aerobics class. Synth brass, 909 claps, cowbell, synth toms, the slap bass, the vocoder's "one more!". */
export const cues: CueSet = {
  // A synth-brass stab on the dominant with a clap and cowbell, then the i chord on the 808 and gated snare.
  tell({ hit, play }, b) {
    for (const n of [7, 11, 14]) play('synbrass', 0, b.beatS * 0.3, 0, -1, 0.6, n)
    hit('clap909', 0, 0.9)
    hit('cowbell', 0, 0.7)
    play('synbrass', b.beatS, b.beatS * 0.7, [0, 2, 4, 7], 0, 1.1)
    hit('kick808', b.beatS, 1)
    hit('gatesnare', b.beatS, 0.8)
  },
  // A synth-tom fill down through the first beat, then the brass stab, clap and the vocoder's "one more!".
  frenzy({ hit, play }, b) {
    const step = b.beatS / 4
    for (const [i, tom] of ['syntomhi', 'syntomhi', 'syntommid', 'syntomlo'].entries()) hit(tom, i * step, 0.9)
    hit('kick808', 0, 1)
    play('synbrass', b.beatS, b.beatS * 0.8, [0, 2, 4, 7], 1, 1.1)
    hit('kick808', b.beatS, 1)
    hit('clap909', b.beatS, 1)
    play('vocoder', b.beatS, b.beatS * 0.35, 4, 0, 0.8)
    play('vocoder', b.beatS * 1.5, b.beatS * 0.6, 7, 0, 0.9)
  },
  // The toms' fill down, then the synth brass and the cowbell on the gate.
  showstopper({ hit, major }, b) {
    for (const [i, tom] of ['syntomhi', 'syntomhi', 'syntommid', 'syntomlo'].entries()) hit(tom, (i * b.beatS) / 4, 1)
    for (const at of [b.beatS, b.beatS * 1.5]) {
      major().play('synbrass', at, b.beatS * 0.4, [0, 2, 4, 7], 0, 1.3)
      hit('gatesnare', at, 1)
      hit('cowbell', at, 0.7)
    }
  },
  // The workout pocket: the slap bass's octaves on the sixteenths, claps on two and four, a cowbell on the offbeats.
  lift({ hit, play }, b) {
    const step = b.beatS / 4
    for (let i = 0; i < b.beats * 4; i++) {
      if (i % 4 !== 1) play('fmbass', i * step, step * 0.5, 0, i % 2 ? -1 : -2, i % 4 ? 0.35 : 0.6)
      if (i % 4 === 2) hit('cowbell', i * step, 0.45)
    }
    for (let i = 1; i < b.beats; i += 2) hit('clap909', i * b.beatS, 0.6)
  },
  // The final set: a cowbell count-off, then the brass chord climbing a tone at a time, a synth-tom fill to finish.
  arrival({ hit, play }) {
    for (let i = 0; i < 4; i++) hit('cowbell', i * 0.25, i === 3 ? 1 : 0.75)
    for (let k = 0; k < 3; k++) {
      const at = 1 + k * 0.55
      for (const deg of [0, 2, 4]) play('synbrass', at, 0.4, deg, 0, 0.6, 2 * k)
      hit('kick808', at, 1)
      hit('gatesnare', at + 0.27, 0.7)
    }
    for (const [i, tom] of ['syntomhi', 'syntommid', 'syntomlo'].entries()) hit(tom, 2.65 + i * 0.09, 0.9)
  },
  // A low synth tom and a clap.
  hit({ hit }) {
    hit('syntomlo', 0, 1)
    hit('clap909', 0, 0.5)
  },
  // The gated snare and the 808, the brass's major chord, a tom fill down and the FM bell running up.
  defeat({ hit, major }) {
    const m = major()
    hit('kick808', 0, 1)
    hit('gatesnare', 0, 1)
    m.play('synbrass', 0, 1.2, [0, 2, 4, 7], 0, 1.3)
    for (const [i, tom] of ['syntomhi', 'syntommid', 'syntomlo'].entries()) hit(tom, 0.45 + i * 0.1, 0.8)
    m.run('fmbell', 0.8, 0.06, 0.12, [0, 2, 4, 7, 9, 11, 14], 1, 0.8)
  },
  // The FM bell up the key over a cowbell.
  pickup({ hit, run }) {
    hit('cowbell', 0, 0.6)
    run('fmbell', 0, 0.05, 0.1, [0, 2, 4, 7], 1, 1)
  },
  // An FM bell over a synth-brass swell.
  star({ play }, deg, i) {
    play('fmbell', 0, 0.3, deg, 1, 0.9)
    play('synbrass', 0, 0.25 + i * 0.3, deg, 0, 0.5)
  },
}
