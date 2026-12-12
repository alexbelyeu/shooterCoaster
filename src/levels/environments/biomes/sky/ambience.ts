import type { WorldAmbienceDraw } from '@/audio/arcade/ambience'

/** The sky's ambience (#1446, SOUND-BIBLE.md "World briefs"): drawn in its world's chunk, from the engine's kit. */
export const ambience: WorldAmbienceDraw = ({ F, noise, drift, band, creak, gull }) => ({
  // Thin high wind; gulls far below, timber creaking, a sail snapping.
  spec: { bedDb: 0, width: 0.8, detailDb: -1, detailEveryS: [5, 10], detailM: [50, 160] },
  bed(S, out, t0, t1) {
    const air = band(S, out, t0, t1, 'bandpass', 2400, 0.8)
    drift(air.gain.gain, t0, t1, 0.15, 0.6, 0.8, 2)
    const whoosh = band(S, out, t0, t1, 'bandpass', 350, 1.5, 0, 1.012)
    drift(whoosh.filter.frequency, t0, t1, 220, 520, 1, 2.4)
    drift(whoosh.gain.gain, t0, t1, 0.2, 0.7, 1, 2.2)
  },
  details: [
    // Gulls far below.
    (S, out, t) => {
      const far = F(S, 'lowpass', 1500, 0.7)
      far.connect(out)
      gull(S, far, t, 0.5, 1900, 1150, 0.6)
      gull(S, far, t + 0.7, 0.25, 2000, 1300, 0.5)
    },
    (S, out, t) => creak(S, out, t, 0.9, 600, 0.6),
    // A sail snapping full.
    (S, out, t) => {
      noise(S, out, t, { type: 'bandpass', f: 1100, q: 0.8, a: 0.001, tau: 0.035, peak: 1 })
      for (let k = 1; k < 6; k++) noise(S, out, t + k * 0.05, { type: 'bandpass', f: 900, q: 1, a: 0.001, tau: 0.015, peak: 0.4 / k })
    },
  ],
})
