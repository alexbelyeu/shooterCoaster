import type { CueSet } from '@/audio/arcade/cues'

/** Level 4: the waltz. Celesta, glass harmonica, sleigh bells and high pizz; no low end, apart from the Yeti's. */
export const cues: CueSet = {
  // The dominant on celesta under the sleigh bells, then the glass harmonica's i chord with the triangle.
  tell({ hit, play }, b) {
    hit('sleighbells', 0, 0.9)
    for (const n of [7, 11, 14]) play('celesta', 0, b.beatS * 0.6, 0, 0, 0.7, n)
    play('glass', b.beatS, b.beatS * 2, [0, 2, 4], 1, 1.2)
    play('celesta', b.beatS, b.beatS, 7, 1, 0.8)
    hit('tri', b.beatS, 0.8)
    hit('sleighbells', b.beatS, 1)
  },
  // Sleigh bells on every eighth, the celesta skating up the key, the glass chord on the second beat.
  frenzy({ hit, play, run }, b) {
    for (let i = 0; i < 4; i++) hit('sleighbells', i * b.beatS / 2, i % 2 ? 0.6 : 1)
    run('celesta', 0, b.beatS / 4, b.beatS / 4, [0, 2, 4, 7], 1, 0.9)
    play('glass', b.beatS, b.beatS * 2, [0, 2, 4, 7], 1, 1.3)
    hit('tri', b.beatS, 1)
  },
  // The strings' waltz lift to the major, the celesta tumbling down over sleigh bells.
  showstopper({ hit, major }, b) {
    const m = major()
    hit('sleighbells', 0, 1)
    m.run('celesta', 0, b.beatS / 7, 0.2, [14, 11, 9, 7, 4, 2, 0], 0, 1)
    m.play('strings', b.beatS, b.beatS * 1.5, [0, 2, 4, 7], 0, 1.4)
    hit('tri', b.beatS, 0.8)
    hit('sleighbells', b.beatS, 1)
  },
  // The oom-pah-pah up high: pizz on one, a celesta dyad on two and three, sleigh bells on every eighth.
  lift({ hit, play }, b) {
    for (let i = 0; i < b.beats; i++) {
      const at = i * b.beatS
      if (i % 3 === 0) play('pizz', at, b.beatS * 0.5, 0, 0, 0.8)
      else play('celesta', at, b.beatS * 0.4, [2, 4], 1, 0.6)
      hit('sleighbells', at, 0.55)
      hit('sleighbells', at + b.beatS / 2, 0.3)
    }
  },
  // The danse macabre: low pizz and timpani on the hemiola's cross-beat, the glass harmonica bending out of tune.
  arrival({ play }) {
    for (let i = 0; i < 6; i++) {
      play('pizz', i * 0.36, 0.2, i % 2 ? 4 : 0, -1, 0.9)
      if (i % 2 === 0) play('timpani', i * 0.36, 0.3, 0, -1, 0.8)
    }
    play('glass', 0.2, 2.4, 4, 1, 0.9)
    play('glass', 0.9, 1.8, 4, 1, 0.6, -0.45)
    play('glass', 1.4, 1.5, 3, 1, 0.5, 0.3)
  },
  // A mid tom under a glass ping.
  hit({ hit, play }) {
    hit('tommid', 0, 0.9)
    play('celesta', 0, 0.08, 7, 1, 0.9)
  },
  // The waltz snaps back: a celesta run, the glass harmonica's major chord, sleigh bells and the triangle.
  defeat({ hit, major }) {
    const m = major()
    hit('tri', 0, 1)
    for (let i = 0; i < 6; i++) hit('sleighbells', i * 0.17, 1 - i * 0.12)
    m.run('celesta', 0.05, 0.06, 0.15, [0, 2, 4, 7, 9, 11, 14], 1, 0.9)
    m.play('glass', 0.45, 2.2, [0, 2, 4, 7], 1, 1.4)
  },
  // The celesta up the key, the glass harmonica on the octave.
  pickup({ play, run }) {
    run('celesta', 0, 0.05, 0.1, [0, 2, 4, 7], 1, 1)
    play('glass', 0.2, 0.6, 7, 1, 0.8)
  },
  // Celesta and glass.
  star({ play }, deg, i) {
    play('celesta', 0, 0.3, deg, 1, 0.9)
    play('glass', 0, 0.4 + i * 0.3, deg, 1, 0.6)
  },
}
