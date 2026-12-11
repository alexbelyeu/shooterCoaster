import type { WorldAmbienceDraw } from '@/audio/arcade/ambience'

/** The Theme Park's ambience (#1446, SOUND-BIBLE.md "World briefs"): drawn in its world's chunk, from the engine's kit. */
export const ambience: WorldAmbienceDraw = ({ G, partial, band, babble, railClatter }) => ({
  // The fair's crowd murmur; a cheer off a ride, a far coaster's train rattling over its joints, a bell far off.
  spec: { bedDb: 0, width: 0.6, detailDb: -2, detailEveryS: [4, 9], detailM: [90, 200] },
  bed(S, out, t0, t1) {
    babble(S, out, t0, t1, 0.5, 0.18)
    band(S, out, t0, t1, 'lowpass', 700, 0.7, 0.18, 0.991)
  },
  details: [
    // A cheer off a ride.
    (S, out, t) => {
      const swell = G(S)
      swell.connect(out)
      swell.gain.setValueAtTime(0, t)
      swell.gain.linearRampToValueAtTime(1, t + 0.35)
      swell.gain.setTargetAtTime(0, t + 0.6, 0.35)
      babble(S, swell, t, t + 2, 1, 0.07)
    },
    (S, out, t) => railClatter(S, out, t, 1.8, 1),
    // A bell rung far off.
    (S, out, t) => {
      for (const [f, peak] of [[1318, 0.5], [2637, 0.25], [3520, 0.15]]) partial(S, out, t, f, { a: 0.001, tau: 0.35, peak })
    },
  ],
})
