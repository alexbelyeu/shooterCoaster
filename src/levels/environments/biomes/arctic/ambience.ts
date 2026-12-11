import type { WorldAmbienceDraw } from '@/audio/arcade/ambience'

/** The arctic's ambience (#1446, SOUND-BIBLE.md "World briefs"): drawn in its world's chunk, from the engine's kit. */
export const ambience: WorldAmbienceDraw = ({ partial, noise, drift, band, groan }) => ({
  // A howling wind; the ice creaking and cracking.
  spec: { bedDb: 0, width: 0.7, detailDb: 0, detailEveryS: [5, 10], detailM: [50, 160] },
  bed(S, out, t0, t1) {
    for (const [lo, hi, rate] of [[340, 620, 1], [480, 820, 1.017]]) {
      const howl = band(S, out, t0, t1, 'bandpass', lo, 10, 0, rate)
      drift(howl.filter.frequency, t0, t1, lo, hi, 0.9, 2)
      drift(howl.gain.gain, t0, t1, 0.3, 1.4, 0.8, 1.8)
    }
    band(S, out, t0, t1, 'highpass', 3500, 0.7, 0.05, 0.989)
  },
  details: [
    (S, out, t) => groan(S, out, t, 1.3, 70, 420, 0.6),
    // A crack running through the ice: a snap and its singing ring.
    (S, out, t) => {
      noise(S, out, t, { type: 'highpass', f: 2000, q: 0.7, a: 0.0005, tau: 0.015, peak: 0.8 })
      partial(S, out, t, 1900, { a: 0.001, tau: 0.18, peak: 0.4, bend: 1.7, bendTau: 0.06 })
      partial(S, out, t + 0.01, 3100, { a: 0.001, tau: 0.1, peak: 0.25, bend: 1.5, bendTau: 0.05 })
    },
    // A far shelf settling: a crack and a long low rumble.
    (S, out, t) => {
      noise(S, out, t, { type: 'bandpass', f: 1200, q: 1, a: 0.001, tau: 0.02, peak: 0.5 })
      noise(S, out, t, { type: 'lowpass', f: 260, q: 0.8, a: 0.02, tau: 0.45, peak: 1 })
    },
  ],
})
