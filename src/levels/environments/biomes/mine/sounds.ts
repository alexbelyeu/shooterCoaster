import type { AmbienceKit } from '@/audio/arcade/ambience'
import type { Recipe } from '@/audio/arcade/recipes'

const fixed = (s: number) => () => s

/** The mine's own SFX (`WorldAmbience.sounds`): drawn in its world's chunk, not the engine's `recipes.ts`, so the shared JS doesn't carry them. */
export function sounds({ partial, noise }: AmbienceKit): readonly Recipe[] {
  return [
    // Echo (#1410): a sonar ping, a high sine with a quick bloom, and its faint return off the rock.
    { id: 'echoPing', lengthS: fixed(1.1), render(S, out, t) {
      partial(S, out, t, 1660, { a: 0.003, tau: 0.2, peak: 0.7 })
      partial(S, out, t + 0.36, 1620, { a: 0.02, tau: 0.25, peak: 0.16 })
    } },
    // The Singing Geode's hum (#1413): a low drone on the crystal's note and its fifth, swelling as the car comes down the straight.
    { id: 'geodeHum', lengthS: fixed(3.4), render(S, out, t) {
      partial(S, out, t, 98, { type: 'triangle', a: 2.2, tau: 0.5, peak: 0.6 })
      partial(S, out, t, 147, { a: 2.4, tau: 0.45, peak: 0.25 })
      partial(S, out, t + 0.4, 784, { a: 1.8, tau: 0.4, peak: 0.06 })
    } },
    // The geode sings (#1413): a deep resonant note with a long tail, then the crystals down the walls ringing after it, high
    // glassy partials coming in one after another as the wave runs out across the cavern.
    { id: 'geodeSing', lengthS: fixed(5.5), render(S, out, t) {
      partial(S, out, t, 49, { type: 'triangle', a: 0.02, tau: 1.8, peak: 0.8 })
      partial(S, out, t, 98, { a: 0.01, tau: 1.6, peak: 0.55 })
      partial(S, out, t, 196, { a: 0.01, tau: 1.2, peak: 0.25 })
      partial(S, out, t, 271, { a: 0.005, tau: 0.7, peak: 0.12 })
      noise(S, out, t, { type: 'lowpass', f: 180, q: 0.8, a: 0.01, tau: 0.5, peak: 0.3 })
      const RING = [1568, 2349, 1976, 2637, 1760, 3136, 2093, 2794]
      for (let i = 0; i < RING.length; i++) {
        const at = t + 0.25 + i * 0.28
        partial(S, out, at, RING[i], { a: 0.002, tau: 0.6, peak: 0.12 * (1 - i * 0.07) })
        partial(S, out, at, RING[i] * 2.76, { a: 0.002, tau: 0.25, peak: 0.03 })
      }
    } },
  ]
}
