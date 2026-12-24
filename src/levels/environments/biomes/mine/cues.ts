import type { Band, CueSet } from '@/audio/arcade/cues'

/** The music box running down: each note later still and further out of tune. */
function unwind(play: Band['play']) {
  for (const [i, deg] of [9, 7, 4, 2].entries()) play('musicbox', 0.1 + i * (0.16 + 0.04 * i), 0.3, deg, 1, 0.9, -0.08 * i)
}

/** Level 10: the lullaby. The heartbeat, the cursed music box a hair out of tune, rail clanks, drips, the drone. */
export const cues: CueSet = {
  // A heartbeat, the music box's fifth then its tonic a hair flat, a drip, a rail clank on the second beat.
  tell({ hit, play }, b) {
    hit('heartbeat', 0, 1)
    play('musicbox', 0, b.beatS * 0.6, 4, 1, 0.9)
    play('musicbox', b.beatS, b.beatS, 0, 1, 0.9, -0.3)
    hit('heartbeat', b.beatS, 0.9)
    hit('anvil', b.beatS, 0.35)
    hit('drip', b.beatS * 1.6, 0.8)
  },
  // The heartbeat doubling, the strings in tremolo on a minor second, the music box detuning above: fear, not a party.
  frenzy({ hit, play }, b) {
    for (let i = 0; i < 4; i++) hit('heartbeat', i * b.beatS / 2, 1)
    for (let i = 0; i < 20; i++) play('strings', i * 0.05, 0.05, [0, 1], 0, 0.6 + 0.02 * i)
    play('musicbox', b.beatS, b.beatS, 7, 1, 0.9, -0.4)
    hit('tomlo', b.beatS, 1)
  },
  // The heart stops, the choir's low minor chord, the music box running down over it (the defeat's fall, unresolved).
  showstopper({ play }) {
    play('choir', 0, 2.4, [0, 2, 4], -1, 0.8)
    unwind(play)
  },
  // The racing heartbeat on the 4 + 3 limp, the strings' tremolo under it, one drip.
  lift({ hit, play }, b) {
    for (let i = 0; i < b.beats; i++) {
      if (i % 2 === 0 || i === b.beats - 1) hit('heartbeat', i * b.beatS, i ? 0.45 : 1)
      for (let k = 0; k < 4; k++) play('strings', (i + k / 4) * b.beatS, b.beatS / 5, 0, 0, 0.15)
    }
    hit('drip', 3.5 * b.beatS, 0.6)
  },
  // The band arrives late: the drone, a pounding low tom and anvil rail, the ghost choir's wail, the music box detuned.
  arrival({ hit, play }) {
    play('drone', 0, 3, 0, -2, 1)
    for (let i = 0; i < 6; i++) {
      hit('tomlo', 0.2 + i * 0.3, 0.7 + i * 0.05)
      if (i % 2) hit('anvil', 0.2 + i * 0.3, 0.45)
    }
    play('choir', 0.8, 1.8, 4, 0, 0.8)
    play('choir', 1.1, 1.5, 4, 0, 0.6, 1)
    play('musicbox', 2.2, 0.6, 0, 1, 0.8, 0.45)
  },
  // A low tom and a rail clank.
  hit({ hit }) {
    hit('tomlo', 0, 1)
    hit('anvil', 0, 0.35)
  },
  // The music box winding down, each note flatter and slower, onto a major chord; one heartbeat, then one drip.
  defeat({ hit, major }) {
    const m = major()
    hit('tomlo', 0, 1)
    hit('heartbeat', 0, 1)
    unwind(m.play)
    m.play('musicbox', 1.1, 1.2, [0, 2, 4], 1, 1)
    m.play('drone', 0, 2.4, 0, -2, 0.8)
    hit('drip', 2.4, 0.9)
  },
  // The music box up the key and a drip.
  pickup({ hit, run }) {
    run('musicbox', 0, 0.06, 0.12, [0, 2, 4, 7], 1, 1)
    hit('drip', 0.3, 0.9)
  },
  // The music box, a hair out of tune, over a drip.
  star({ hit, play }, deg, i) {
    play('musicbox', 0, 0.4 + i * 0.3, deg, 1, 0.9, -0.1 * i)
    hit('drip', 0.08, 0.5)
  },
}
