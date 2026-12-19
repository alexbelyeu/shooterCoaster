import type { AmbienceKit, WorldAmbienceDraw } from '@/audio/arcade/ambience'
import type { SynthCore } from '@/audio/scrim/synth'
import { sounds } from './sounds'

/** Iron wheels over rail joints, far off. Drawn here, not in the engine's kit, so only the worlds that use it download it (the shared JS budget). */
function railClatter({ noise }: AmbienceKit, S: SynthCore, out: AudioNode, t: number, d: number, peak: number) {
  for (let at = t + 0.05; at < t + d - 0.1; at += 0.16) noise(S, out, at, { f: 1100, q: 3, tau: 0.012, peak: peak * Math.sin((Math.PI * (at - t)) / d) })
}

/** Voices babbling: noise through the vowel formants, each band's level flickering at syllable rate. */
function babble({ band, drift }: AmbienceKit, S: SynthCore, out: AudioNode, t0: number, t1: number, level: number, syllableS: number) {
  ;[
    [320, 3],
    [750, 4],
    [1250, 5],
  ].forEach(([f, q], i) => {
    const { gain } = band(S, out, t0, t1, 'bandpass', f, q, 0)
    drift(gain.gain, t0, t1, 0, level / (1 + i * 0.4), syllableS * 0.5, syllableS * 1.5)
  })
}

/** The Theme Park's ambience (#1446, SOUND-BIBLE.md "World briefs"): drawn in its world's chunk, from the engine's kit. */
export const ambience: WorldAmbienceDraw = (kit) => {
  return {
    // The fair's crowd murmur; a cheer off a ride, a far coaster's train rattling over its joints.
    spec: {
      bedDb: 0,
      width: 0.6,
    },
    bed(S, out, t0, t1) {
      babble(kit, S, out, t0, t1, 0.5, 0.18)
    },
    details: [
      // A cheer off a ride.
      (S, out, t) => babble(kit, S, out, t, t + 2, 1, 0.07),
      (S, out, t) => railClatter(kit, S, out, t, 1.8, 1),
      // A knot of talk by a queue.
      (S, out, t) => babble(kit, S, out, t, t + 1.4, 0.7, 0.13),
    ],
    sounds: sounds(kit),
  }
}
