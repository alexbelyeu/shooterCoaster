import type { WorldAmbienceDraw } from '@/audio/arcade/ambience'

/** The gym's ambience (#1446, SOUND-BIBLE.md "World briefs"): drawn in its world's chunk, from the engine's kit. */
export const ambience: WorldAmbienceDraw = ({ F, partial, noise, hitDrum, rand, band, babble }) => ({
  // The hall's room tone and the murmur of climbers; a boombox far off, a carabiner's clink, a fall onto the mats.
  spec: { bedDb: 0, width: 0.5, detailDb: -2, detailEveryS: [5, 10], detailM: [30, 90] },
  bed(S, out, t0, t1) {
    band(S, out, t0, t1, 'lowpass', 500, 0.7, 0.25)
    babble(S, out, t0, t1, 0.3, 0.3)
  },
  details: [
    // A boombox across the hall: one bar of a beat, muffled.
    (S, out, t) => {
      const far = F(S, 'lowpass', 800, 0.7)
      far.connect(out)
      const beat = 0.35
      ;['kick', 'snare', 'kick', 'kick', 'snare'].forEach((drum, i) => hitDrum(S, far, drum, t + [0, 1, 2, 2.5, 3][i] * beat, 0.8))
    },
    // A carabiner's clink.
    (S, out, t) => {
      for (const at of [t, t + 0.11]) for (const [f, peak] of [[3200, 0.4], [4700, 0.3], [6100, 0.2]]) partial(S, out, at, f * rand(0.97, 1.03), { a: 0.0005, tau: 0.04, peak })
    },
    // A climber dropping onto the mats.
    (S, out, t) => {
      partial(S, out, t, 62, { a: 0.003, tau: 0.09, peak: 0.9 })
      noise(S, out, t, { type: 'lowpass', f: 300, q: 0.7, a: 0.002, tau: 0.06, peak: 0.8 })
      noise(S, out, t + 0.02, { type: 'bandpass', f: 1500, q: 0.8, a: 0.01, tau: 0.08, peak: 0.25 })
    },
  ],
})
