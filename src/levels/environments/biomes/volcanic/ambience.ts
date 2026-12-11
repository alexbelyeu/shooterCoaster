import type { WorldAmbienceDraw } from '@/audio/arcade/ambience'

/** The volcano's ambience (#1446, SOUND-BIBLE.md "World briefs"): drawn in its world's chunk, from the engine's kit. */
export const ambience: WorldAmbienceDraw = ({ F, partial, noise, hitDrum, rand, drift, band }) => ({
  // Lava rumble and bubbling; a steam hiss, a machine's stomp far off.
  spec: { bedDb: 5, width: 0.5, detailDb: 0, detailEveryS: [4, 9], detailM: [60, 180] },
  bed(S, out, t0, t1) {
    drift(band(S, out, t0, t1, 'bandpass', 95, 1.2, 0.7).gain.gain, t0, t1, 0.4, 0.7, 0.8, 1.8)
    drift(band(S, out, t0, t1, 'highpass', 6000, 0.7, 0, 1.013).gain.gain, t0, t1, 0, 0.05, 0.5, 1.4)
    for (let at = t0 + rand(0.1, 0.5); at < t1 - 0.3; at += rand(0.3, 0.9)) {
      partial(S, out, at, rand(70, 150), { a: 0.004, tau: 0.05, peak: rand(0.15, 0.35), bend: 0.6, bendTau: 0.03 })
    }
  },
  details: [
    (S, out, t) => {
      const { gain } = band(S, out, t, t + 1.8, 'highpass', 3200, 0.7, 0)
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(0.7, t + 0.15)
      gain.gain.setTargetAtTime(0, t + 0.5, 0.35)
    },
    // A machine's stomp far off: two blows and the clank of iron.
    (S, out, t) => {
      const far = F(S, 'lowpass', 900, 0.7)
      far.connect(out)
      for (const at of [t, t + 0.45]) {
        hitDrum(S, far, 'kick', at, 1)
        partial(S, far, at + 0.01, 310, { type: 'triangle', a: 0.001, tau: 0.08, peak: 0.4 })
      }
    },
    // A big lava bubble.
    (S, out, t) => {
      partial(S, out, t, 120, { a: 0.01, tau: 0.12, peak: 0.8, bend: 0.5, bendTau: 0.06 })
      noise(S, out, t + 0.05, { type: 'lowpass', f: 400, q: 1, a: 0.005, tau: 0.08, peak: 0.6 })
    },
  ],
})
