import type { WorldAmbienceDraw } from '@/audio/arcade/ambience'
import { sounds } from './sounds'
import { voice } from './voice'

/** The volcano's ambience (#1446, SOUND-BIBLE.md "World briefs"): drawn in its world's chunk, from the engine's kit. */
export const ambience: WorldAmbienceDraw = (kit) => {
  const { muffle, partial, noise, hitDrum, rand, drift, band } = kit
  return {
    // Lava rumble and bubbling; a steam hiss, a machine's stomp far off.
    spec: { bedDb: 5, width: 0.5 },
    bed(S, out, t0, t1) {
      drift(band(S, out, t0, t1, 'bandpass', 95, 1.2, 0.7).gain.gain, t0, t1, 0.4, 0.7, 0.8, 1.8)
      for (let at = t0 + rand(0.1, 0.5); at < t1 - 0.3; at += rand(0.3, 0.9)) {
        partial(S, out, at, rand(70, 150), { a: 0.004, tau: 0.05, peak: 0.25, bend: 0.6, bendTau: 0.03 })
      }
    },
    details: [
      // A steam vent's hiss.
      (S, out, t) => noise(S, out, t, { type: 'highpass', f: 3200, a: 0.15, tau: 0.45, peak: 0.7 }),
      // A machine's stomp far off: two blows and the clank of iron.
      (S, out, t) => {
        const far = muffle(S, out, 900)
        for (const at of [t, t + 0.45]) {
          hitDrum(S, far, 'kick', at, 1)
          partial(S, far, at, 310, { type: 'triangle', tau: 0.08, peak: 0.4 })
        }
      },
      // A big lava bubble.
      (S, out, t) => {
        partial(S, out, t, 120, { a: 0.01, tau: 0.12, bend: 0.5, bendTau: 0.06 })
        noise(S, out, t, { type: 'lowpass', f: 400, a: 0.005, tau: 0.08, peak: 0.6 })
      },
    ],
    sounds: sounds(kit),
    voice: voice(kit),
  }
}
