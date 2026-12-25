import type { AmbienceKit } from '@/audio/arcade/ambience'
import type { Recipe } from '@/audio/arcade/recipes'

/** The ocean's own SFX (`WorldAmbience.sounds`): drawn in its world's chunk, not the engine's `recipes.ts`, so the shared JS doesn't carry them. */
export function sounds({ tone, hiss, miss }: AmbienceKit): readonly Recipe[] {
  return [
    // A miss (#2657). The sea: a plop closing over the round, and its spray.
    miss(tone('sine', 520, 0.002, 0.02, 0.8, 0.45, 0.02), hiss('bandpass', 1500, 0.7, 0.008, 0.026, 0.6, 0.008)),
  ]
}
