import type { WorldAmbienceDraw } from '@/audio/arcade/ambience'

/**
 * __NAME__'s ambience (#1446): a placeholder a room's hum and three far details until its brief in SOUND-BIBLE.md "World briefs" is
 * drawn. Its levels and schedule are `AMBIENCE.__BIOME__` in `src/audio/ambience.ts`; the kit is `AMBIENCE_KIT`.
 */
export const ambience: WorldAmbienceDraw = ({ band, drift, whistle, creak }) => ({
  bed(S, out, t0, t1) {
    band(S, out, t0, t1, 'lowpass', 400, 0.7, 0.3)
    drift(band(S, out, t0, t1, 'bandpass', 1200, 2, 0, 1.01).gain.gain, t0, t1, 0, 0.08, 1, 2.5)
  },
  details: [
    (S, out, t) => whistle(S, out, t, 0.6, 1800, 1300, 0.5),
    (S, out, t) => creak(S, out, t, 0.6, 700, 0.5),
    (S, out, t) => whistle(S, out, t, 0.9, 900, 1400, 0.4, 'triangle'),
  ],
})
