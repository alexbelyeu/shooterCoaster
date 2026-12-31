import type { WorldAmbienceDraw } from '@/audio/arcade/ambience'
import { sounds } from './sounds'
import { voice } from './voice'

/** The sky's ambience (#1446, SOUND-BIBLE.md "World briefs"): drawn in its world's chunk, from the engine's kit. */
export const ambience: WorldAmbienceDraw = (kit) => {
  const { noise, band, partial } = kit
  return {
    // Thin high wind; gulls far below, timber creaking, a sail snapping.
    spec: { bedDb: 0, width: 0.8, detailDb: -1, detailEveryS: [5, 10], detailM: [50, 160] },
    bed(S, out, t0, t1) {
      band(S, out, t0, t1, 'bandpass', 2400, 0.8, 0.3)
      band(S, out, t0, t1, 'lowpass', 500, 1, 0.4, 1.012)
    },
    details: [
      // Gulls far below.
      (S, out, t) => {
        partial(S, out, t, 1150, { type: 'sawtooth', tau: 0.167, peak: 0.4, bend: 1.652, bendTau: 0.25 })
      },
      // Timber creaking under strain: 16 ticks speeding up (~0.4 s; the gaps shrink geometrically, so count them, never
      // loop to a time they converge short of: that hung the bake, #1818).
      (S, out, t) => {
        for (let i = 0, at = t, gap = 0.035; i < 16; i++, at += gap, gap *= 0.92) noise(S, out, at, { type: 'bandpass', f: 600 * kit.rand(0.9, 1.1), q: 6, tau: 0.004, peak: 0.5 })
      },
      // A sail snapping full.
      (S, out, t) => {
        noise(S, out, t, { type: 'bandpass', f: 1100, q: 0.8, tau: 0.035 })
        noise(S, out, t + 0.07, { type: 'bandpass', f: 900, tau: 0.03, peak: 0.4 })
      },
    ],
    sounds: sounds(kit),
    voice: voice(kit),
  }
}
