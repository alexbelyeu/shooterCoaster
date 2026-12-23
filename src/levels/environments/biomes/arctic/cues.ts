import type { AmbienceKit } from '@/audio/arcade/ambience'
import type { CueSet } from '@/audio/arcade/cues'

/** Level 4: the waltz. Celesta, glass harmonica, sleigh bells and high pizz; no low end, apart from the Yeti's. */
export const cues = (kit: AmbienceKit): CueSet => {
  const { chord, run, note, major, hitDrum, playInstrument, DOMINANT } = kit
  return {
    // The dominant on celesta under the sleigh bells, then the glass harmonica's i chord with the triangle.
    tell(S, out, t, b) {
      hitDrum(S, out, 'sleighbells', t, 0.9)
      for (const n of DOMINANT) playInstrument(S, out, 'celesta', t, b.beatS * 0.6, b.key.tonic + n, 0.7)
      chord(S, out, 'glass', t + b.beatS, b.beatS * 2, b, [0, 2, 4], 1, 1.2)
      chord(S, out, 'celesta', t + b.beatS, b.beatS, b, [7], 1, 0.8)
      hitDrum(S, out, 'tri', t + b.beatS, 0.8)
      hitDrum(S, out, 'sleighbells', t + b.beatS, 1)
    },
    // Sleigh bells on every eighth, the celesta skating up the key, the glass chord on the second beat.
    frenzy(S, out, t, b) {
      for (let i = 0; i < 4; i++) hitDrum(S, out, 'sleighbells', t + i * b.beatS / 2, i % 2 ? 0.6 : 1)
      run(S, out, 'celesta', t, b.beatS / 4, b.beatS / 4, b, [0, 2, 4, 7], 1, 0.9)
      chord(S, out, 'glass', t + b.beatS, b.beatS * 2, b, [0, 2, 4, 7], 1, 1.3)
      hitDrum(S, out, 'tri', t + b.beatS, 1)
    },
    // The strings' waltz lift to the major, the celesta tumbling down over sleigh bells.
    showstopper(S, out, t, b) {
      const m = major(b)
      hitDrum(S, out, 'sleighbells', t, 1)
      run(S, out, 'celesta', t, b.beatS / 7, 0.2, m, [14, 11, 9, 7, 4, 2, 0], 0, 1)
      chord(S, out, 'strings', t + b.beatS, b.beatS * 1.5, m, [0, 2, 4, 7], 0, 1.4)
      hitDrum(S, out, 'tri', t + b.beatS, 0.8)
      hitDrum(S, out, 'sleighbells', t + b.beatS, 1)
    },
    // The oom-pah-pah up high: pizz on one, a celesta dyad on two and three, sleigh bells on every eighth.
    lift(S, out, t, b) {
      for (let i = 0; i < b.beats; i++) {
        const at = t + i * b.beatS
        if (i % 3 === 0) chord(S, out, 'pizz', at, b.beatS * 0.5, b, [0], 0, 0.8)
        else chord(S, out, 'celesta', at, b.beatS * 0.4, b, [2, 4], 1, 0.6)
        hitDrum(S, out, 'sleighbells', at, 0.55)
        hitDrum(S, out, 'sleighbells', at + b.beatS / 2, 0.3)
      }
    },
    // The danse macabre: low pizz and timpani on the hemiola's cross-beat, the glass harmonica bending out of tune.
    arrival(S, out, t, b) {
      for (let i = 0; i < 6; i++) {
        chord(S, out, 'pizz', t + i * 0.36, 0.2, b, [i % 2 ? 4 : 0], -1, 0.9)
        if (i % 2 === 0) chord(S, out, 'timpani', t + i * 0.36, 0.3, b, [0], -1, 0.8)
      }
      chord(S, out, 'glass', t + 0.2, 2.4, b, [4], 1, 0.9)
      playInstrument(S, out, 'glass', t + 0.9, 1.8, note(b, 4, 1) - 0.45, 0.6)
      playInstrument(S, out, 'glass', t + 1.4, 1.5, note(b, 3, 1) + 0.3, 0.5)
    },
    // A mid tom under a glass ping.
    hit(S, out, t, b) {
      hitDrum(S, out, 'tommid', t, 0.9)
      chord(S, out, 'celesta', t, 0.08, b, [7], 1, 0.9)
    },
    // The waltz snaps back: a celesta run, the glass harmonica's major chord, sleigh bells and the triangle.
    defeat(S, out, t, b) {
      const m = major(b)
      hitDrum(S, out, 'tri', t, 1)
      for (let i = 0; i < 6; i++) hitDrum(S, out, 'sleighbells', t + i * 0.17, 1 - i * 0.12)
      run(S, out, 'celesta', t + 0.05, 0.06, 0.15, m, [0, 2, 4, 7, 9, 11, 14], 1, 0.9)
      chord(S, out, 'glass', t + 0.45, 2.2, m, [0, 2, 4, 7], 1, 1.4)
    },
    // The celesta up the key, the glass harmonica on the octave.
    pickup(S, out, t, b) {
      run(S, out, 'celesta', t, 0.05, 0.1, b, [0, 2, 4, 7], 1, 1)
      chord(S, out, 'glass', t + 0.2, 0.6, b, [7], 1, 0.8)
    },
    // Celesta and glass.
    star(S, out, t, b, deg, i) {
      chord(S, out, 'celesta', t, 0.3, b, [deg], 1, 0.9)
      chord(S, out, 'glass', t, 0.4 + i * 0.3, b, [deg], 1, 0.6)
    },
  }
}
