import type { Band, CueSet } from '@/audio/arcade/cues'
import type { BakeSpec } from '@/audio/arcade/recipes'

/** A steam valve venting. */
function steam(noise: Band['noise'], at: number, tau: number, vel: number) {
  noise(at, { type: 'highpass', f: 4200, q: 0.5, a: 0.02, tau, peak: 0.35 * vel })
}

/** The whole forge at once: the choir and the power chord on `root`, the big kick, a crash, the anvil. */
function drop({ hit, play }: Band, b: BakeSpec, at: number, root: number) {
  play('choir', at, b.beatS * 1.6, [root, root + 2, root + 4], 0, 1.2)
  play('distguitar', at, b.beatS * 1.4, [root, root + 4, root + 7], -2, 1.2)
  hit('bigkick', at, 1)
  hit('crash', at, 0.7)
  hit('anvil', at, 0.8)
}

/** Level 5: the forge. Drop-C power chords, anvils, a big kick, the choir, steam. */
export const cues: CueSet = {
  // Two palm-muted chugs on the root, then the power chord rung out with an anvil and the big kick.
  tell({ hit, play }, b) {
    const step = b.beatS / 4
    for (let i = 0; i < 2; i++) {
      play('distguitar', i * step, step * 0.6, [0, 4], -2, 1)
      hit('bigkick', i * step, 0.9)
    }
    play('distguitar', b.beatS, b.beatS * 1.2, [0, 4, 7], -2, 1.2)
    hit('bigkick', b.beatS, 1)
    hit('anvil', b.beatS, 1)
  },
  // A sixteenth chug through the first beat, the choir's chord and the power chord on the second, anvil and crash.
  frenzy(band, b) {
    const { hit, play } = band
    const step = b.beatS / 4
    for (let i = 0; i < 4; i++) play('distguitar', i * step, step * 0.6, [0, 4], -2, i ? 0.8 : 1.1)
    hit('bigkick', 0, 1)
    hit('anvil', 0, 1)
    drop(band, b, b.beatS, 0)
  },
  // Two slams: the drop a fourth up, then home, one anvil between.
  showstopper(band, b) {
    const { hit } = band
    drop(band, b, 0, 3)
    hit('anvil', b.beatS / 2, 0.8)
    drop(band, b, b.beatS, 0)
  },
  // The machine grid: a muted chug on every sixteenth, the anvil on the backbeat.
  lift({ hit, play }, b) {
    const step = b.beatS / 4
    for (let i = 0; i < b.beats * 4; i++) play('distguitar', i * step, step * 0.5, 0, -2, i % 4 ? 0.45 : 0.8)
    for (let i = 1; i < b.beats; i += 2) hit('anvil', i * b.beatS, 0.6)
  },
  // Doom half-time: the lowest string rings, the choir holds a long minor chord, one anvil strike, then another.
  arrival({ hit, play, noise }) {
    hit('bigkick', 0, 1)
    hit('anvil', 0, 1)
    play('distguitar', 0, 2.4, [0, 4], -2, 1.2)
    play('choir', 0.1, 2.6, [0, 2, 4], -1, 1.3)
    hit('bigkick', 1.5, 0.9)
    hit('anvil', 1.5, 0.8)
    steam(noise, 1.6, 0.5, 1)
  },
  // An anvil on the big kick, a breath of steam.
  hit({ hit, noise }) {
    hit('anvil', 0, 0.9)
    hit('bigkick', 0, 0.6)
    steam(noise, 0.02, 0.06, 0.6)
  },
  // Big kick, crash and anvil, the choir's major chord over the power chord ringing, the valves venting.
  defeat({ hit, major, noise }) {
    const m = major()
    hit('bigkick', 0, 1)
    hit('crash', 0, 1)
    hit('anvil', 0, 1)
    m.play('distguitar', 0, 2, [0, 4, 7], -2, 1.1)
    m.play('choir', 0.15, 2.4, [0, 2, 4, 7], 0, 1.4)
    steam(noise, 0.3, 0.7, 1.2)
  },
  // The bell up the key over one light anvil.
  pickup({ hit, run }) {
    hit('anvil', 0, 0.5)
    run('bell', 0, 0.055, 0.1, [0, 2, 4, 7], 0, 0.9)
  },
  // The choir on the note, an anvil under it.
  star({ hit, play }, deg, i) {
    play('choir', 0, 0.4 + i * 0.35, deg, 0, 0.9)
    hit('anvil', 0, 0.4 + i * 0.2)
  },
}
