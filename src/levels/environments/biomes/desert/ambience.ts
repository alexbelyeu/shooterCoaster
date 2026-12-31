import type { WorldAmbienceDraw } from '@/audio/arcade/ambience'
import { sounds } from './sounds'
import { voice } from './voice'

/** The desert's ambience (#1446, SOUND-BIBLE.md "World briefs"): drawn in its world's chunk, from the engine's kit. */
export const ambience: WorldAmbienceDraw = (kit) => {
  const { drift, band, pulsed, partial } = kit
  return {
    // Wind over sand in gusts; a hawk's cry far up, a sand hiss, a rattlesnake's buzz.
    spec: { bedDb: -2, width: 0.7, detailEveryS: [6, 12], detailM: [100, 220] },
    bed(S, out, t0, t1) {
      const gust = band(S, out, t0, t1, 'bandpass', 600, 3)
      drift(gust.filter.frequency, t0, t1, 320, 1100, 0.8, 2)
      drift(gust.gain.gain, t0, t1, 0.25, 1, 1, 2.5)
      band(S, out, t0, t1, 'lowpass', 220, 0.7, 0.3, 0.987)
      drift(band(S, out, t0, t1, 'highpass', 5000, 0.7, 0, 1.011).gain.gain, t0, t1, 0, 0.12, 0.6, 1.6)
    },
    details: [
      // A hawk's "kee-eeer" far up.
      (S, out, t) => partial(S, out, t, 1600, { type: 'triangle', tau: 0.333, peak: 0.6, bend: 1.688, bendTau: 0.5 }),
      // A gust lifting sand.
      (S, out, t) => {
        const { filter, gain } = band(S, out, t, t + 1.8, 'bandpass', 2000, 1.5, 0)
        filter.frequency.setValueAtTime(1800, t)
        filter.frequency.exponentialRampToValueAtTime(6000, t + 0.8)
        filter.frequency.exponentialRampToValueAtTime(2200, t + 1.6)
        gain.gain.setValueAtTime(0, t)
        gain.gain.linearRampToValueAtTime(1, t + 0.7)
        gain.gain.linearRampToValueAtTime(0, t + 1.7)
      },
      // A rattlesnake's buzz.
      (S, out, t) => {
        const { gain } = band(S, out, t, t + 1.3, 'highpass', 4500, 0.7, 0)
        pulsed(S, gain, out, 'square', 55, t, t + 1.3)
        gain.gain.setValueAtTime(0, t)
        gain.gain.linearRampToValueAtTime(0.6, t + 0.1)
        gain.gain.setTargetAtTime(0, t + 0.9, 0.12)
      },
    ],
    sounds: sounds(kit),
    voice: voice(kit),
  }
}
