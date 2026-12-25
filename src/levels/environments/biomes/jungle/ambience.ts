import type { WorldAmbienceDraw } from '@/audio/arcade/ambience'
import { sounds } from './sounds'

/** The jungle's ambience (#1446, SOUND-BIBLE.md "World briefs"): drawn in its world's chunk, from the engine's kit. */
export const ambience: WorldAmbienceDraw = (kit) => {
  const { G, F, O, partial, rand, drift, band, pulsed } = kit
  return {
    // Insects and the waterfall; birds calling, a frog.
    spec: { bedDb: -4, width: 0.8, detailDb: -1, detailEveryS: [3, 7], detailM: [40, 140] },
    bed(S, out, t0, t1) {
      // Cicadas: a high band pulsing at 45 Hz, swelling in and out.
      const cicada = band(S, out, t0, t1, 'bandpass', 5600, 4, 0)
      pulsed(S, cicada.gain, out, 'sine', 45, t0, t1)
      drift(cicada.gain.gain, t0, t1, 0.05, 0.4, 0.8, 2)
      // Crickets: three-chirp groups.
      for (let at = t0 + 0.1; at < t1 - 0.2; at += rand(0.5, 0.8)) for (let k = 0; k < 3; k++) partial(S, out, at + k * 0.045, 4300, { a: 0.003, tau: 0.008, peak: 0.12 })
      // The waterfall: broad and steady.
      band(S, out, t0, t1, 'lowpass', 1400, 0.6, 0.4, 0.993)
    },
    details: [
      (S, out, t) => {
        for (let k = 0; k < 8; k++) partial(S, out, t + k * 0.07, 3700, { tau: 0.017, peak: 0.4, bend: 0.757, bendTau: 0.025 })
      },
      (S, out, t) => {
        partial(S, out, t, 2500, { tau: 0.117, peak: 0.5, bend: 0.76, bendTau: 0.175 })
        partial(S, out, t + 0.45, 1800, { tau: 0.167, peak: 0.5, bend: 1.278, bendTau: 0.25 })
      },
      // A frog's croak, twice.
      (S, out, t) => {
        for (const at of [t, t + 0.6]) {
          const g = G(S)
          const bp = F(S, 'bandpass', 650, 3)
          bp.connect(g).connect(out)
          g.gain.setValueAtTime(0, at)
          g.gain.linearRampToValueAtTime(0.7, at + 0.03)
          g.gain.setTargetAtTime(0, at + 0.3, 0.04)
          const voice = G(S, 1)
          O(S, 'sawtooth', 140, at, at + 0.5).connect(voice)
          pulsed(S, voice, bp, 'square', 26, at, at + 0.5)
        }
      },
    ],
    sounds: sounds(kit),
  }
}
