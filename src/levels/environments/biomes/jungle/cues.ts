import type { Band, CueSet } from '@/audio/arcade/cues'

/** Every drum together and a "HEY!". */
function everyone(hit: Band['hit'], at: number) {
  hit('tumba', at, 1)
  hit('conga', at, 1)
  hit('shout', at, 1)
}

/** Level 8: the drum ensemble. The talking drum calls, log drums, tumba and congas answer with a shout; marimba. */
export const cues: CueSet = {
  // The talking drum's call, bent down from the fifth, then the ensemble's answer and a "hey!".
  tell({ hit, play }, b) {
    const pulse = b.beatS / 3
    play('talkingdrum', 0, pulse * 1.5, 4, -1, 1)
    play('talkingdrum', pulse * 2, pulse, 2, -1, 0.8)
    play('logdrum', b.beatS, 0.3, 0, -1, 1)
    play('logdrum', b.beatS, 0.3, 4, -1, 0.8)
    hit('tumba', b.beatS, 1)
    hit('conga', b.beatS, 0.9)
    hit('shout', b.beatS, 0.8)
  },
  // Unison hits on the rolling triplets, the marimba chord and a loud "HEY!" on the second beat.
  frenzy({ hit, play }, b) {
    const pulse = b.beatS / 3
    for (const p of [0, 2, 3]) {
      hit('tumba', p * pulse, p === 3 ? 1 : 0.8)
      hit('conga', p * pulse, 0.7)
      play('logdrum', p * pulse, 0.25, p === 3 ? 0 : 4, -1, 0.9)
    }
    play('marimba', b.beatS, b.beatS, [0, 2, 4, 7], 0, 1.2)
    hit('shout', b.beatS, 1)
    for (let p = 4; p < 9; p++) hit('shaker', p * pulse, 0.5)
  },
  // The talking drum rolls up, then every drum and a "HEY!" twice, the marimba's chord ringing.
  showstopper({ play, run, hit }, b) {
    run('talkingdrum', 0, b.beatS / 6, 0.12, [0, 0, 2, 2, 4], -1, 1)
    for (const k of [1, 5 / 3]) {
      everyone(hit, b.beatS * k)
      play('marimba', b.beatS * k, b.beatS, [0, 2, 4, 7], 0, 1.2)
    }
  },
  // The bell timeline over the bar's twelve pulses, a shaker on each, the marimba on the beats.
  lift({ hit, play }, b) {
    const pulse = b.beatS / 3
    const bell = [1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1]
    const arp = [0, 4, 2, 4]
    for (let p = 0; p < b.beats * 3; p++) {
      if (bell[p % bell.length]) hit('cowbell', p * pulse, 0.5)
      hit('shaker', p * pulse, p % 3 ? 0.25 : 0.45)
      if (p % 3 === 0) play('marimba', p * pulse, pulse * 2, arp[(p / 3) % arp.length], 0, 0.6)
    }
  },
  // Call and response: the talking drum calls twice, the ensemble answers louder, then every drum on the guardian's steps.
  arrival({ hit, play }) {
    for (const [call, deg] of [[0, 4], [0.7, 2]] as const) {
      play('talkingdrum', call, 0.3, deg, -1, 1)
      const answer = call + 0.35
      hit('tumba', answer, 0.8 + call * 0.2)
      play('logdrum', answer, 0.3, 0, -1, 0.9)
      hit('shout', answer, 0.75)
    }
    for (const [i, at] of [1.5, 1.95, 2.4].entries()) {
      hit('tumba', at, 1)
      hit('conga', at, 0.9)
      play('logdrum', at, 0.3, 0, -1, 1)
      if (i === 2) hit('shout', at, 1)
    }
  },
  // A tumba slap and the low log drum.
  hit({ hit, play }) {
    hit('tumba', 0, 1)
    play('logdrum', 0, 0.15, 0, -1, 0.8)
  },
  // Every drum together and a "HEY!", the marimba running up the major key, the log drums on the triad.
  defeat({ hit, major }) {
    const m = major()
    everyone(hit, 0)
    m.run('marimba', 0.15, 0.06, 0.2, [0, 2, 4, 7, 9, 11, 14], 0, 0.9)
    for (const [i, deg] of [0, 2, 4].entries()) m.play('logdrum', 0.7 + i * 0.18, 0.3, deg, -1, 0.9)
    hit('shout', 1.25, 0.8)
  },
  // The marimba up the key and a log drum on the octave.
  pickup({ play, run }) {
    run('marimba', 0, 0.05, 0.12, [0, 2, 4, 7], 0, 1)
    play('logdrum', 0.2, 0.3, 7, -1, 0.8)
  },
  // Marimba over a log drum.
  star({ play }, deg, i) {
    play('marimba', 0, 0.4, deg, 1, 0.9)
    play('logdrum', 0, 0.3 + i * 0.1, deg, 0, 0.7)
  },
}
