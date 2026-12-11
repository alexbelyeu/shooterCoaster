import type { WorldAmbienceDraw } from '@/audio/arcade/ambience'

/** The mine's ambience (#1446, SOUND-BIBLE.md "World briefs"): drawn in its world's chunk, from the engine's kit. */
export const ambience: WorldAmbienceDraw = ({ G, O, partial, drift, band, groan, railClatter }) => ({
  // The shaft's low air; a drip, a timber's groan, a cart rattling far off.
  spec: { bedDb: 0, width: 0.5, detailDb: 0, detailEveryS: [3, 7], detailM: [30, 120] },
  bed(S, out, t0, t1) {
    band(S, out, t0, t1, 'bandpass', 85, 1.4, 0.5)
    for (const hz of [55, 55.6]) {
      const hum = G(S, 0.04)
      hum.connect(out)
      O(S, 'sine', hz, t0, t1).connect(hum)
    }
    drift(band(S, out, t0, t1, 'bandpass', 1200, 2, 0, 1.01).gain.gain, t0, t1, 0, 0.06, 1, 2.5)
  },
  details: [
    // A drip into a pool.
    (S, out, t) => partial(S, out, t, 1500, { a: 0.001, tau: 0.06, peak: 0.6, bend: 0.55, bendTau: 0.015 }),
    (S, out, t) => groan(S, out, t, 1.4, 55, 300, 0.6),
    (S, out, t) => railClatter(S, out, t, 2, 0.8),
  ],
})
