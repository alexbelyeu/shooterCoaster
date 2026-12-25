import type { WorldAmbienceDraw } from '@/audio/arcade/ambience'

/**
 * __NAME__'s ambience (#1446): a placeholder room hum and three far details until its brief in SOUND-BIBLE.md "World briefs" is
 * drawn, at the quieter worlds' levels; the kit is `AMBIENCE_KIT`.
 */
export const ambience: WorldAmbienceDraw = ({ band, drift, partial, noise, hiss, miss }) => ({
  spec: { bedDb: -2, width: 0.6, detailDb: -2, detailEveryS: [6, 12], detailM: [80, 200] },
  bed(S, out, t0, t1) {
    band(S, out, t0, t1, 'lowpass', 400, 0.7, 0.3)
    drift(band(S, out, t0, t1, 'bandpass', 1200, 2, 0, 1.01).gain.gain, t0, t1, 0, 0.08, 1, 2.5)
  },
  details: [
    (S, out, t) => partial(S, out, t, 1800, { a: 0.03, tau: 0.2, peak: 0.4, bend: 0.75, bendTau: 0.3 }),
    (S, out, t) => noise(S, out, t, { type: 'bandpass', f: 700, q: 6, a: 0.001, tau: 0.05, peak: 0.5 }),
    (S, out, t) => partial(S, out, t, 900, { a: 0.05, tau: 0.3, peak: 0.3, bend: 1.4, bendTau: 0.4 }),
  ],
  // A missed shot (#2657): plain a hard floor until the world's ground has its own; no two worlds may share one.
  sounds: [miss(hiss('bandpass', 1800, 1.5, 0.0005, 0.012, 0.9))],
})
