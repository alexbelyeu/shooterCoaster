import type { CueSet } from '@/audio/arcade/cues'

/** A dub delay: the strike, then `throws` repeats `gapS` apart, each `fb` quieter. */
function echoes(from: number, gapS: number, throws: number, fb: number, strike: (afrom: number, vel: number) => void) {
  for (let i = 0; i <= throws; i++) strike(from + i * gapS, Math.pow(fb, i))
}

/** Level 3: the dub. Melodica and skank thrown into a dotted-eighth echo, an 808 drop, the siren. */
export const cues: CueSet = {
  // A melodica stab thrown into the echo, then the one-drop: kick and rim together, echoed.
  tell({ hit, play }, b) {
    const gap = b.beatS * 0.75
    echoes(0, gap, 3, 0.5, (at, v) => play('melodica', at, 0.16, [4, 6, 8], 0, 1.1 * v))
    hit('kick808', b.beatS, 1)
    echoes(b.beatS, gap, 2, 0.45, (at, v) => hit('rim', at, v))
  },
  // The dub siren wailing over an 808 drop, the melodica chord thrown into the echo on the second beat.
  frenzy({ hit, play }, b) {
    hit('kick808', 0, 1)
    play('siren', 0, b.beatS * 2 + 0.6, 4, 1, 1)
    echoes(b.beatS, b.beatS * 0.75, 2, 0.5, (at, v) => play('melodica', at, 0.18, [0, 2, 4], 1, 1.1 * v))
    hit('rim', b.beatS, 0.9)
  },
  // The melodica's chord thrown into its echo over the sub, the siren rising through it.
  showstopper({ hit, play }, b) {
    hit('kick808', 0, 1)
    play('siren', 0, b.beatS * 2, 4, 0, 0.7)
    echoes(0, b.beatS * 0.75, 4, 0.6, (at, v) => {
      play('melodica', at, 0.2, [0, 2, 4, 7], 0, 1.4 * v)
      hit('rim', at, v)
    })
  },
  // The skank on every offbeat, the rim on three with its echo.
  lift({ hit, play }, b) {
    for (let i = 0; i < b.beats; i++) play('organ', (i + 0.5) * b.beatS, b.beatS * 0.15, [0, 2, 4], 0, 0.8)
    echoes(2 * b.beatS, b.beatS * 0.75, 1, 0.45, (at, v) => hit('rim', at, 0.8 * v))
  },
  // The dub-out: an 808 drop, the sub bass an octave down, the melodica's last phrase thrown into long feedback.
  arrival({ hit, play }) {
    hit('kick808', 0, 1)
    play('synbass', 0, 1.4, 0, -2, 0.9)
    const gap = 0.3
    for (const [at, deg] of [[0.1, 4], [0.5, 2], [0.9, 0]] as const) {
      echoes(at, gap, 4, 0.55, (e, v) => play('melodica', e, 0.2, deg, 1, 0.8 * v))
    }
    echoes(1.6, gap, 3, 0.5, (at, v) => hit('rim', at, v))
  },
  // A rim and the 808 under it.
  hit({ hit }) {
    hit('rim', 0, 1)
    hit('kick808', 0, 0.6)
  },
  // The siren up a fourth, an 808 drop, the melodica's major chord and the steel drum thrown into the echo.
  defeat({ hit, major }) {
    const m = major()
    hit('kick808', 0, 1)
    m.play('siren', 0, 2.2, 0, 1, 0.8)
    echoes(0.2, 0.35, 4, 0.55, (at, v) => m.play('melodica', at, 0.3, [0, 2, 4], 1, 1.2 * v))
    m.run('steeldrum', 0.2, 0.09, 0.12, [0, 2, 4, 7], 1, 0.8)
  },
  // The steel drum up the key, its top note thrown into the echo.
  pickup({ play, run }) {
    run('steeldrum', 0, 0.06, 0.1, [0, 2, 4], 1, 1)
    echoes(0.18, 0.2, 3, 0.5, (at, v) => play('steeldrum', at, 0.12, 7, 1, v))
  },
  // A melodica note with the steel drum's echo after it.
  star({ play }, deg, i) {
    play('melodica', 0, 0.25 + i * 0.2, deg, 1, 0.8)
    echoes(0, 0.22, 2 + i, 0.5, (at, v) => play('steeldrum', at, 0.1, deg, 2, 0.6 * v))
  },
}
