import type { AmbienceKit } from '@/audio/arcade/ambience'
import type { Recipe } from '@/audio/arcade/recipes'
import { createRng } from '@/utils/rng'
import { DUNE_SLIP } from './duneSlip'

/** The desert's own SFX (`WorldAmbience.sounds`): drawn in its world's chunk, not the engine's `recipes.ts`, so the shared JS doesn't carry them. */
export function sounds({ partial, noise, hitDrum, pour, hiss, miss }: AmbienceKit): readonly Recipe[] {
  return [
    // A miss (#2657). Sand: a dry puff, its grains falling back.
    miss(hiss('bandpass', 2100, 1.2, 0.005, 0.024, 0.9), hiss('bandpass', 3600, 1.5, 0.012, 0.018, 0.35, 0.03)),
    // The dune slip (#1554, level 2's `DUNE_SLIP`): the cornice cracks, then a low pouring rumble with a grain hiss over it runs
    // the slide's length (`breakS` + `runS`), sinking in pitch and thinning out as the fan settles. Only a level with a slip.
    { id: 'duneSlip', lengthS: () => 3.6, when: (b) => b.duneSlip, render(S, out, t) {
      noise(S, out, t, { type: 'bandpass', f: 1900, q: 0.9, a: 0.0005, tau: 0.025, peak: 0.9 })
      noise(S, out, t + 0.045, { type: 'bandpass', f: 3200, q: 1.4, a: 0.0005, tau: 0.012, peak: 0.5 })
      partial(S, out, t, 130, { type: 'triangle', a: 0.002, tau: 0.12, peak: 0.75, bend: 1.7, bendTau: 0.04 })
      hitDrum(S, out, 'kick', t + 0.02, 0.45)
      const from = t + 0.2
      const end = t + DUNE_SLIP.breakS + DUNE_SLIP.runS
      pour(S, out, from, end, { type: 'lowpass', fromHz: 280, toHz: 120, q: 0.8, peak: 0.8, rise: 0.45, fadeTau: 0.3 })
      pour(S, out, from, end, { type: 'bandpass', fromHz: 900, toHz: 420, q: 0.6, peak: 0.75, rise: 0.3, fadeTau: 0.22 })
      pour(S, out, from + 0.1, end, { type: 'bandpass', fromHz: 3200, toHz: 1700, q: 0.8, peak: 0.3, rise: 0.25, fadeTau: 0.18 })
      // The grains: a trickle of ticks, thick at the break and thinning as the slide slows.
      const rng = createRng(1554)
      for (let i = 0; i < 48; i++) {
        const u = (i + rng()) / 48
        noise(S, out, from + (end + 0.3 - from) * u ** 1.6, { type: 'bandpass', f: 4200 + 1800 * rng(), q: 2.2, a: 0.0005, tau: 0.004, peak: 0.28 * (1 - 0.7 * u) })
      }
    } },
  ]
}
