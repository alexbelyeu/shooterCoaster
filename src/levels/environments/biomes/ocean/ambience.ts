import type { WorldAmbienceDraw } from '@/audio/arcade/ambience'

/** The ocean's ambience (#1446, SOUND-BIBLE.md "World briefs"): drawn in its world's chunk, from the engine's kit. */
export const ambience: WorldAmbienceDraw = ({ band, creak, gull }) => ({
  bed(S, out, t0, t1) {
    // One wave a loop (the second voice, half a loop on, brings the other side's): it gathers, breaks, and washes out.
    const surf = band(S, out, t0, t1, 'lowpass', 400, 0.6)
    const { filter, gain } = surf
    const w = t0 + 0.3
    filter.frequency.setValueAtTime(350, w)
    filter.frequency.exponentialRampToValueAtTime(2600, w + 2)
    filter.frequency.exponentialRampToValueAtTime(500, w + 5.2)
    gain.gain.setValueAtTime(0.15, w)
    gain.gain.linearRampToValueAtTime(1, w + 2.1)
    gain.gain.exponentialRampToValueAtTime(0.15, w + 5.2)
    band(S, out, t0, t1, 'bandpass', 160, 1, 0.3, 0.993)
  },
  details: [
    (S, out, t) => {
      for (let k = 0; k < 3; k++) gull(S, out, t + k * 0.32, 0.22, 2100, 1250, 0.6)
    },
    (S, out, t) => gull(S, out, t, 0.7, 1900, 1100, 0.6),
    (S, out, t) => creak(S, out, t, 0.7, 850, 0.6),
  ],
})
