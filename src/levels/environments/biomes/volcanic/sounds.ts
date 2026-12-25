import type { AmbienceKit } from '@/audio/arcade/ambience'
import type { Recipe } from '@/audio/arcade/recipes'

/** The volcano's own SFX (`WorldAmbience.sounds`): drawn in its world's chunk, not the engine's `recipes.ts`, so the shared JS doesn't carry them. */
export function sounds({ G, F, partial, noiseSrc, tone, hiss, miss }: AmbienceKit): readonly Recipe[] {
  return [
    // A miss (#2657). The crust: a brittle crack and the embers' sizzle.
    miss(tone('triangle', 330, 0.0005, 0.009, 0.7, 1.5, 0.006), hiss('highpass', 6200, 0.7, 0.01, 0.028, 0.6)),
    // The Overflow (#1386): the lava starting to rise over the plain, a deep rumble under the music, swelling for 4 s, rolling
    // with a slow pulse and dying away as the lake slows. Only a level that overflows.
    { id: 'overflowRumble', lengthS: () => 11, when: (b) => b.overflow, render(S, out, t) {
      const lp = F(S, 'lowpass', 110, 0.9)
      lp.frequency.setValueAtTime(70, t)
      lp.frequency.exponentialRampToValueAtTime(160, t + 4)
      lp.frequency.exponentialRampToValueAtTime(80, t + 10.5)
      const g = G(S)
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.8, t + 4)
      for (let i = 1; i <= 6; i++) g.gain.linearRampToValueAtTime(i % 2 ? 0.55 : 0.75, t + 4 + i)
      g.gain.exponentialRampToValueAtTime(0.001, t + 10.8)
      noiseSrc(S, t, t + 11).connect(lp).connect(g).connect(out)
      partial(S, out, t, 41, { type: 'sine', a: 3, tau: 3, peak: 0.45 })
    } },
  ]
}
