import type { AmbienceKit } from '@/audio/arcade/ambience'
import type { Recipe } from '@/audio/arcade/recipes'

/** The jungle's own SFX (`WorldAmbience.sounds`): drawn in its world's chunk, not the engine's `recipes.ts`, so the shared JS doesn't carry them. */
export function sounds({ tone, hiss, miss }: AmbienceKit): readonly Recipe[] {
  return [
    // A miss (#2657). Mud and leaves: a wet squelch, then a rustle.
    miss(tone('sine', 240, 0.004, 0.018, 0.7, 0.55, 0.025), hiss('bandpass', 1050, 2, 0.003, 0.014, 0.6), hiss('bandpass', 4300, 1.5, 0.006, 0.014, 0.3, 0.035)),
  ]
}
