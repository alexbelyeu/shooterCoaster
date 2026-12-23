import type { AmbienceKit } from '@/audio/arcade/ambience'
import type { CueSet } from '@/audio/arcade/cues'
import type { SynthCore } from '@/audio/scrim/synth'

/** Level 8: the drum ensemble. The talking drum calls, log drums, tumba and congas answer with a shout; marimba. */
export const cues = (kit: AmbienceKit): CueSet => {
  const { chord, run, note, major, hitDrum, playInstrument } = kit
  /** Every drum together and a "HEY!". */
  function everyone(S: SynthCore, out: AudioNode, t: number) {
    hitDrum(S, out, 'tumba', t, 1)
    hitDrum(S, out, 'conga', t, 1)
    hitDrum(S, out, 'shout', t, 1)
  }
  return {
    // The talking drum's call, bent down from the fifth, then the ensemble's answer and a "hey!".
    tell(S, out, t, b) {
      const pulse = b.beatS / 3
      playInstrument(S, out, 'talkingdrum', t, pulse * 1.5, note(b, 4, -1), 1)
      playInstrument(S, out, 'talkingdrum', t + pulse * 2, pulse, note(b, 2, -1), 0.8)
      playInstrument(S, out, 'logdrum', t + b.beatS, 0.3, note(b, 0, -1), 1)
      playInstrument(S, out, 'logdrum', t + b.beatS, 0.3, note(b, 4, -1), 0.8)
      hitDrum(S, out, 'tumba', t + b.beatS, 1)
      hitDrum(S, out, 'conga', t + b.beatS, 0.9)
      hitDrum(S, out, 'shout', t + b.beatS, 0.8)
    },
    // Unison hits on the rolling triplets, the marimba chord and a loud "HEY!" on the second beat.
    frenzy(S, out, t, b) {
      const pulse = b.beatS / 3
      for (const p of [0, 2, 3]) {
        hitDrum(S, out, 'tumba', t + p * pulse, p === 3 ? 1 : 0.8)
        hitDrum(S, out, 'conga', t + p * pulse, 0.7)
        playInstrument(S, out, 'logdrum', t + p * pulse, 0.25, note(b, p === 3 ? 0 : 4, -1), 0.9)
      }
      chord(S, out, 'marimba', t + b.beatS, b.beatS, b, [0, 2, 4, 7], 0, 1.2)
      hitDrum(S, out, 'shout', t + b.beatS, 1)
      for (let p = 4; p < 9; p++) hitDrum(S, out, 'shaker', t + p * pulse, 0.5)
    },
    // The talking drum rolls up, then every drum and a "HEY!" twice, the marimba's chord ringing.
    showstopper(S, out, t, b) {
      run(S, out, 'talkingdrum', t, b.beatS / 6, 0.12, b, [0, 0, 2, 2, 4], -1, 1)
      for (const k of [1, 5 / 3]) {
        everyone(S, out, t + b.beatS * k)
        chord(S, out, 'marimba', t + b.beatS * k, b.beatS, b, [0, 2, 4, 7], 0, 1.2)
      }
    },
    // The bell timeline over the bar's twelve pulses, a shaker on each, the marimba on the beats.
    lift(S, out, t, b) {
      const pulse = b.beatS / 3
      const bell = [1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1]
      const arp = [0, 4, 2, 4]
      for (let p = 0; p < b.beats * 3; p++) {
        if (bell[p % bell.length]) hitDrum(S, out, 'cowbell', t + p * pulse, 0.5)
        hitDrum(S, out, 'shaker', t + p * pulse, p % 3 ? 0.25 : 0.45)
        if (p % 3 === 0) playInstrument(S, out, 'marimba', t + p * pulse, pulse * 2, note(b, arp[(p / 3) % arp.length], 0), 0.6)
      }
    },
    // Call and response: the talking drum calls twice, the ensemble answers louder, then every drum on the guardian's steps.
    arrival(S, out, t, b) {
      for (const [call, deg] of [[0, 4], [0.7, 2]] as const) {
        playInstrument(S, out, 'talkingdrum', t + call, 0.3, note(b, deg, -1), 1)
        const answer = t + call + 0.35
        hitDrum(S, out, 'tumba', answer, 0.8 + call * 0.2)
        playInstrument(S, out, 'logdrum', answer, 0.3, note(b, 0, -1), 0.9)
        hitDrum(S, out, 'shout', answer, 0.75)
      }
      for (const [i, at] of [1.5, 1.95, 2.4].entries()) {
        hitDrum(S, out, 'tumba', t + at, 1)
        hitDrum(S, out, 'conga', t + at, 0.9)
        playInstrument(S, out, 'logdrum', t + at, 0.3, note(b, 0, -1), 1)
        if (i === 2) hitDrum(S, out, 'shout', t + at, 1)
      }
    },
    // A tumba slap and the low log drum.
    hit(S, out, t, b) {
      hitDrum(S, out, 'tumba', t, 1)
      playInstrument(S, out, 'logdrum', t, 0.15, note(b, 0, -1), 0.8)
    },
    // Every drum together and a "HEY!", the marimba running up the major key, the log drums on the triad.
    defeat(S, out, t, b) {
      const m = major(b)
      everyone(S, out, t)
      run(S, out, 'marimba', t + 0.15, 0.06, 0.2, m, [0, 2, 4, 7, 9, 11, 14], 0, 0.9)
      for (const [i, deg] of [0, 2, 4].entries()) playInstrument(S, out, 'logdrum', t + 0.7 + i * 0.18, 0.3, note(m, deg, -1), 0.9)
      hitDrum(S, out, 'shout', t + 1.25, 0.8)
    },
    // The marimba up the key and a log drum on the octave.
    pickup(S, out, t, b) {
      run(S, out, 'marimba', t, 0.05, 0.12, b, [0, 2, 4, 7], 0, 1)
      playInstrument(S, out, 'logdrum', t + 0.2, 0.3, note(b, 7, -1), 0.8)
    },
    // Marimba over a log drum.
    star(S, out, t, b, deg, i) {
      playInstrument(S, out, 'marimba', t, 0.4, note(b, deg, 1), 0.9)
      playInstrument(S, out, 'logdrum', t, 0.3 + i * 0.1, note(b, deg, 0), 0.7)
    },
  }
}
