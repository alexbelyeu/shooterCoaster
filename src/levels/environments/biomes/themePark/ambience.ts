import type { AmbienceKit, WorldAmbienceDraw } from '@/audio/arcade/ambience'
import type { SynthCore } from '@/audio/scrim/synth'

/** Iron wheels over rail joints, far off: paired clacks with a rumble under them. Drawn here, not in the engine's kit, so only the worlds that use it download it (the shared JS budget). */
function railClatter({ F, noise, band }: AmbienceKit, S: SynthCore, out: AudioNode, t: number, d: number, peak: number) {
  const far = F(S, 'lowpass', 1400, 0.7)
  far.connect(out)
  const { gain } = band(S, far, t, t + d + 0.3, 'lowpass', 220, 0.8, 0)
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(peak * 0.6, t + d * 0.3)
  gain.gain.linearRampToValueAtTime(0, t + d)
  for (let at = t + 0.05; at < t + d - 0.1; at += 0.32) {
    for (const k of [0, 0.07])
      noise(S, far, at + k, {
        type: 'bandpass',
        f: 1100,
        q: 3,
        a: 0.001,
        tau: 0.012,
        peak: peak * Math.sin((Math.PI * (at - t)) / d),
      })
  }
}

/** Voices babbling: noise through the vowel formants, each band's level flickering at syllable rate. */
function babble({ band, drift }: AmbienceKit, S: SynthCore, out: AudioNode, t0: number, t1: number, level: number, syllableS: number) {
  ;[
    [320, 3],
    [750, 4],
    [1250, 5],
    [2500, 6],
  ].forEach(([f, q], i) => {
    const { gain } = band(S, out, t0, t1, 'bandpass', f, q, 0, 1 + i * 0.013)
    drift(gain.gain, t0, t1, 0, level / (1 + i * 0.4), syllableS * 0.5, syllableS * 1.5)
  })
}

/** The Theme Park's ambience (#1446, SOUND-BIBLE.md "World briefs"): drawn in its world's chunk, from the engine's kit. */
export const ambience: WorldAmbienceDraw = (kit) => {
  const { G, partial, band } = kit
  return {
    // The fair's crowd murmur; a cheer off a ride, a far coaster's train rattling over its joints, a bell far off.
    spec: {
      bedDb: 0,
      width: 0.6,
      detailDb: -2,
      detailEveryS: [4, 9],
      detailM: [90, 200],
    },
    bed(S, out, t0, t1) {
      babble(kit, S, out, t0, t1, 0.5, 0.18)
      band(S, out, t0, t1, 'lowpass', 700, 0.7, 0.18, 0.991)
    },
    details: [
      // A cheer off a ride.
      (S, out, t) => {
        const swell = G(S)
        swell.connect(out)
        swell.gain.setValueAtTime(0, t)
        swell.gain.linearRampToValueAtTime(1, t + 0.35)
        swell.gain.setTargetAtTime(0, t + 0.6, 0.35)
        babble(kit, S, swell, t, t + 2, 1, 0.07)
      },
      (S, out, t) => railClatter(kit, S, out, t, 1.8, 1),
      // A bell rung far off.
      (S, out, t) => {
        for (const [f, peak] of [
          [1318, 0.5],
          [2637, 0.25],
          [3520, 0.15],
        ])
          partial(S, out, t, f, { a: 0.001, tau: 0.35, peak })
      },
    ],
  }
}
