import type { AmbienceKit, WorldVoice } from '@/audio/arcade/ambience'

const BONE_RATTLE_S = [0, 0.018, 0.041, 0.06, 0.083] as const

/** The mine's gun, hit tick and kill accent (`WorldAmbience.voice`, #1445): drawn in its world's chunk, not the engine's `recipes.ts`. */
export function voice({ tone, hiss, ring, glide, sweep, partial, noise }: AmbienceKit): WorldVoice {
  return {
    // A pickaxe on ore: a hard metallic clink, a puff of rock dust and a dull thud.
    gun: {
      click: [
        tone('sine', 3150, 0.0003, 0.012, 0.6),
        tone('sine', 4870, 0.0003, 0.007, 0.4),
      ],
      body: [
        hiss('lowpass', 900, 0.7, 0.001, 0.016, 0.8, 0.002),
        tone('sine', 66, 0.001, 0.02, 0.75, 2, 0.012),
        hiss('bandpass', 2600, 1.5, 0.002, 0.01, 0.25, 0.01),
      ],
      // The Canary: two quick chirps, the second higher, over a hollow knock.
      prize: [glide('sine', 2100, 0.7, 0.7), glide('sine', 2800, 0.7, 0.6, 0.03), ring('triangle', 330, 0.7)],
    },
    // A chip off rock: a dull tick and grit.
    hit: [
      hiss('lowpass', 2600, 0.8, 0.0005, 0.007, 0.9),
      tone('sine', 940, 0.0005, 0.009, 0.45),
      tone('sine', 2750, 0.0005, 0.005, 0.3),
    ],
    // A pickaxe's clink, a bone rattle and a ghostly whoosh.
    kill(S, out, t) {
      partial(S, out, t, 3120, { a: 0.0003, tau: 0.04, peak: 0.35 })
      partial(S, out, t, 4870, { a: 0.0003, tau: 0.025, peak: 0.2 })
      BONE_RATTLE_S.forEach((dt, i) => noise(S, out, t + 0.02 + dt, { type: 'bandpass', f: 1900 - i * 120, q: 3, a: 0.0005, tau: 0.006, peak: 0.6 - i * 0.08 }))
      sweep(S, out, t + 0.06, 0.22, 500, 2200, 3, 0.35)
    },
  }
}
