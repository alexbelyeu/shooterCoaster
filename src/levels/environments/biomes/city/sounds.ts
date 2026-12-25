import type { AmbienceKit } from '@/audio/arcade/ambience'
import type { Recipe } from '@/audio/arcade/recipes'

/** The city's own SFX (`WorldAmbience.sounds`): drawn in its world's chunk, not the engine's `recipes.ts`, so the shared JS doesn't carry them. */
export function sounds({ tone, hiss, miss }: Pick<AmbienceKit, 'tone' | 'hiss' | 'miss'>): readonly Recipe[] {
  return [
    // A miss (#2657). The wet street: a hard tick on steel and tarmac, and thin spray.
    miss(tone('sine', 2050, 0.0005, 0.007, 0.5), tone('sine', 3380, 0.0005, 0.005, 0.3), hiss('highpass', 7400, 0.6, 0.004, 0.022, 0.6, 0.004)),
  ]
}
