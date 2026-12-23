import type { AmbienceKit } from '@/audio/arcade/ambience'
import type { CueSet } from '@/audio/arcade/cues'

/** Level 3: the dub. Melodica and skank thrown into a dotted-eighth echo, an 808 drop, the siren. */
export const cues = (kit: AmbienceKit): CueSet => {
  const { chord, run, note, major, hitDrum, playInstrument } = kit
  /** A dub delay: the strike, then `throws` repeats `gapS` apart, each `fb` quieter. */
  function echoes(t: number, gapS: number, throws: number, fb: number, strike: (at: number, vel: number) => void) {
    for (let i = 0; i <= throws; i++) strike(t + i * gapS, Math.pow(fb, i))
  }
  return {
    // A melodica stab thrown into the echo, then the one-drop: kick and rim together, echoed.
    tell(S, out, t, b) {
      const gap = b.beatS * 0.75
      echoes(t, gap, 3, 0.5, (at, v) => chord(S, out, 'melodica', at, 0.16, b, [4, 6, 8], 0, 1.1 * v))
      hitDrum(S, out, 'kick808', t + b.beatS, 1)
      echoes(t + b.beatS, gap, 2, 0.45, (at, v) => hitDrum(S, out, 'rim', at, v))
    },
    // The dub siren wailing over an 808 drop, the melodica chord thrown into the echo on the second beat.
    frenzy(S, out, t, b) {
      hitDrum(S, out, 'kick808', t, 1)
      playInstrument(S, out, 'siren', t, b.beatS * 2 + 0.6, note(b, 4, 1), 1)
      echoes(t + b.beatS, b.beatS * 0.75, 2, 0.5, (at, v) => chord(S, out, 'melodica', at, 0.18, b, [0, 2, 4], 1, 1.1 * v))
      hitDrum(S, out, 'rim', t + b.beatS, 0.9)
    },
    // The melodica's chord thrown into its echo over the sub, the siren rising through it.
    showstopper(S, out, t, b) {
      hitDrum(S, out, 'kick808', t, 1)
      playInstrument(S, out, 'siren', t, b.beatS * 2, note(b, 4, 0), 0.7)
      echoes(t, b.beatS * 0.75, 4, 0.6, (at, v) => {
        chord(S, out, 'melodica', at, 0.2, b, [0, 2, 4, 7], 0, 1.4 * v)
        hitDrum(S, out, 'rim', at, v)
      })
    },
    // The skank on every offbeat, the rim on three with its echo.
    lift(S, out, t, b) {
      for (let i = 0; i < b.beats; i++) chord(S, out, 'organ', t + (i + 0.5) * b.beatS, b.beatS * 0.15, b, [0, 2, 4], 0, 0.8)
      echoes(t + 2 * b.beatS, b.beatS * 0.75, 1, 0.45, (at, v) => hitDrum(S, out, 'rim', at, 0.8 * v))
    },
    // The dub-out: an 808 drop, the sub bass an octave down, the melodica's last phrase thrown into long feedback.
    arrival(S, out, t, b) {
      hitDrum(S, out, 'kick808', t, 1)
      playInstrument(S, out, 'synbass', t, 1.4, note(b, 0, -2), 0.9)
      const gap = 0.3
      for (const [at, deg] of [[0.1, 4], [0.5, 2], [0.9, 0]] as const) {
        echoes(t + at, gap, 4, 0.55, (e, v) => playInstrument(S, out, 'melodica', e, 0.2, note(b, deg, 1), 0.8 * v))
      }
      echoes(t + 1.6, gap, 3, 0.5, (at, v) => hitDrum(S, out, 'rim', at, v))
    },
    // A rim and the 808 under it.
    hit(S, out, t) {
      hitDrum(S, out, 'rim', t, 1)
      hitDrum(S, out, 'kick808', t, 0.6)
    },
    // The siren up a fourth, an 808 drop, the melodica's major chord and the steel drum thrown into the echo.
    defeat(S, out, t, b) {
      const m = major(b)
      hitDrum(S, out, 'kick808', t, 1)
      playInstrument(S, out, 'siren', t, 2.2, note(m, 0, 1), 0.8)
      echoes(t + 0.2, 0.35, 4, 0.55, (at, v) => chord(S, out, 'melodica', at, 0.3, m, [0, 2, 4], 1, 1.2 * v))
      run(S, out, 'steeldrum', t + 0.2, 0.09, 0.12, m, [0, 2, 4, 7], 1, 0.8)
    },
    // The steel drum up the key, its top note thrown into the echo.
    pickup(S, out, t, b) {
      run(S, out, 'steeldrum', t, 0.06, 0.1, b, [0, 2, 4], 1, 1)
      echoes(t + 0.18, 0.2, 3, 0.5, (at, v) => playInstrument(S, out, 'steeldrum', at, 0.12, note(b, 7, 1), v))
    },
    // A melodica note with the steel drum's echo after it.
    star(S, out, t, b, deg, i) {
      playInstrument(S, out, 'melodica', t, 0.25 + i * 0.2, note(b, deg, 1), 0.8)
      echoes(t, 0.22, 2 + i, 0.5, (at, v) => playInstrument(S, out, 'steeldrum', at, 0.1, note(b, deg, 2), 0.6 * v))
    },
  }
}
