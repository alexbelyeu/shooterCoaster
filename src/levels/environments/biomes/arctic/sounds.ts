import type { AmbienceKit } from '@/audio/arcade/ambience'
import type { Recipe } from '@/audio/arcade/recipes'

/** Antarctica's own SFX (`WorldAmbience.sounds`): drawn in its world's chunk, not the engine's `recipes.ts`, so the shared JS doesn't carry them. */
export function sounds({ partial, noise, hitDrum, hiss, miss }: AmbienceKit): readonly Recipe[] {
  return [
    // A miss (#2657). Powder snow: a muffled crump and two creaks as it packs.
    miss(hiss('lowpass', 1300, 1.2, 0.004, 0.012, 0.9), hiss('bandpass', 1900, 3, 0.002, 0.007, 0.7, 0.02), hiss('bandpass', 1600, 3, 0.002, 0.007, 0.5, 0.036)),
    // The shelf breaks (#1384): a deep boom, the ice splitting in a run of sharp cracks, and a long groan falling under it.
    { id: 'iceBreak', lengthS: () => 2.6, when: (b) => b.shelfBreak, render(S, out, t) {
      hitDrum(S, out, 'kick', t, 1)
      noise(S, out, t, { type: 'lowpass', f: 240, q: 0.6, a: 0.01, tau: 0.6, peak: 1 })
      for (let i = 0; i < 6; i++) noise(S, out, t + 0.02 + i * 0.07 + (i % 2) * 0.025, { type: 'highpass', f: 2400 + i * 260, q: 0.7, a: 0.0004, tau: 0.02, peak: 0.7 * (1 - i * 0.1) })
      partial(S, out, t + 0.15, 62, { type: 'triangle', a: 0.12, tau: 0.9, peak: 0.55, bend: 1.5, bendTau: 0.6 })
    } },
  ]
}
