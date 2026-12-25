import type { AmbienceKit } from '@/audio/arcade/ambience'
import type { Recipe } from '@/audio/arcade/recipes'

const fixed = (s: number) => () => s

/** The Theme Park's own SFX (`WorldAmbience.sounds`): drawn in its world's chunk, not the engine's `recipes.ts`, so the shared JS doesn't carry them. */
export function sounds({ partial, noise, hitDrum, tone, hiss, miss }: AmbienceKit): readonly Recipe[] {
  return [
    // A miss (#2657). Turf: a soft thud in the soil and a flick of grass.
    miss(hiss('lowpass', 800, 0.8, 0.001, 0.018, 0.9), tone('sine', 165, 0.001, 0.02, 0.5, 1.6, 0.012), hiss('highpass', 3800, 0.6, 0.002, 0.01, 0.2, 0.012)),
    // The tow (#1891), in the Golden Blimp's fairground metal. The catch: the hook's clank on the car (an anvil over a low
    // thud and the hook's own inharmonic ring), then the cable twanging taut, settling down onto its note, a thin zing over it.
    { id: 'towGrapple', lengthS: fixed(1.1), render(S, out, t) {
      hitDrum(S, out, 'anvil', t, 1)
      partial(S, out, t, 70, { type: 'triangle', a: 0.002, tau: 0.12, peak: 0.5, bend: 1.4, bendTau: 0.04 })
      for (const [f, tau, peak] of [[340, 0.05, 0.3], [910, 0.09, 0.22], [1530, 0.06, 0.14]]) partial(S, out, t, f, { type: f < 400 ? 'square' : 'sine', a: 0.001, tau, peak })
      noise(S, out, t, { type: 'bandpass', f: 2200, q: 2, a: 0.0005, tau: 0.015, peak: 0.6 })
      for (const [n, peak] of [[1, 0.55], [2, 0.3], [3, 0.16]]) partial(S, out, t + 0.03, 98 * n, { type: 'triangle', a: 0.003, tau: 0.42 / n, peak, bend: 1.12, bendTau: 0.06 })
      partial(S, out, t + 0.03, 2400, { a: 0.004, tau: 0.22, peak: 0.05, bend: 1.25, bendTau: 0.1 })
    } },
    // The car set down: both bogies' wheels landing on the rails a beat apart, a thump and the rail's ring, a rattle after.
    { id: 'towSetDown', lengthS: fixed(0.9), render(S, out, t) {
      for (const [at, amp] of [[0, 1], [0.07, 0.7]]) {
        hitDrum(S, out, 'tomlo', t + at, amp)
        for (const [f, tau, peak] of [[620, 0.12, 0.25], [1475, 0.08, 0.15], [2310, 0.05, 0.1]]) partial(S, out, t + at, f, { a: 0.001, tau, peak: peak * amp })
        noise(S, out, t + at, { type: 'lowpass', f: 300, q: 0.7, a: 0.002, tau: 0.08, peak: 0.6 * amp })
      }
      for (let i = 0; i < 4; i++) noise(S, out, t + 0.12 + i * 0.045 + (i % 2) * 0.012, { type: 'highpass', f: 2600, q: 0.8, a: 0.0003, tau: 0.008, peak: 0.25 * (1 - i * 0.18) })
    } },
  ]
}
