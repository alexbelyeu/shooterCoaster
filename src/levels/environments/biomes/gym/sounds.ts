import type { AmbienceKit } from '@/audio/arcade/ambience'
import type { Recipe } from '@/audio/arcade/recipes'

const fixed = (s: number) => () => s

/** The gym's own SFX (`WorldAmbience.sounds`): drawn in its world's chunk, not the engine's `recipes.ts`, so the shared JS doesn't carry them. */
export function sounds({ G, F, O, partial, noise, noiseSrc, tone, hiss, miss }: AmbienceKit): readonly Recipe[] {
  return [
    // A miss (#2657). The mat: a padded slap, its chalk jumping.
    miss(tone('sine', 140, 0.001, 0.016, 0.45, 1.8, 0.01), hiss('bandpass', 620, 1, 0.001, 0.012, 0.8)),
    // The catch (#1393): the rope bites on the quickdraw, a taut low twang under the carabiner's snap.
    { id: 'ropeBite', lengthS: fixed(0.6), render(S, out, t) {
      noise(S, out, t, { type: 'highpass', f: 3200, q: 0.8, a: 0.0004, tau: 0.012, peak: 0.7 })
      partial(S, out, t + 0.01, 110, { type: 'triangle', a: 0.002, tau: 0.18, peak: 0.8, bend: 0.85, bendTau: 0.12 })
      partial(S, out, t + 0.01, 220, { a: 0.002, tau: 0.1, peak: 0.3 })
      noise(S, out, t + 0.01, { type: 'bandpass', f: 500, q: 1.5, a: 0.002, tau: 0.08, peak: 0.5 })
    } },
    // The gym cheers the caught climber: a swell of voices (bandpassed noise) under two rising whoops.
    { id: 'cheer', lengthS: fixed(1.8), render(S, out, t) {
      noise(S, out, t + 0.05, { type: 'bandpass', f: 1100, q: 0.9, a: 0.25, tau: 0.5, peak: 0.45 })
      noise(S, out, t + 0.1, { type: 'bandpass', f: 2300, q: 1.2, a: 0.2, tau: 0.4, peak: 0.25 })
      partial(S, out, t + 0.1, 520, { a: 0.06, tau: 0.25, peak: 0.12, bend: 1.4, bendTau: 0.2 })
      partial(S, out, t + 0.35, 640, { a: 0.06, tau: 0.25, peak: 0.1, bend: 1.4, bendTau: 0.2 })
    } },
    // The fire alarm (#1475): the building's electric bell, a gong hammered 17 times a second, ringing three seconds, a
    // breath, then a second ring dying away. One set of inharmonic partials held the whole length, a hammer clatter of
    // high noise beside it, both swelled by every strike's envelope: a dozen nodes, not one set per strike.
    { id: 'fireBell', lengthS: fixed(6), render(S, out, t) {
      const end = t + 5.4
      const ring = G(S)
      const clatter = G(S)
      ring.connect(out)
      clatter.connect(out)
      for (const [ratio, peak] of [[1, 0.5], [1.006, 0.25], [2.41, 0.35], [3.98, 0.2], [5.6, 0.1]]) {
        const o = O(S, 'sine', 980 * ratio, t, end)
        const g = G(S)
        g.gain.value = peak
        o.connect(g).connect(ring)
      }
      noiseSrc(S, t, end).connect(F(S, 'highpass', 3800, 0.7)).connect(clatter)
      ring.gain.setValueAtTime(0, t)
      clatter.gain.setValueAtTime(0, t)
      const strike = (at: number, amp: number) => {
        ring.gain.setTargetAtTime(amp, at, 0.002)
        ring.gain.setTargetAtTime(amp * 0.3, at + 0.008, 0.03)
        clatter.gain.setTargetAtTime(amp * 0.18, at, 0.001)
        clatter.gain.setTargetAtTime(0, at + 0.004, 0.008)
      }
      const period = 1 / 17
      for (let at = t; at < t + 3; at += period) strike(at, 1)
      for (let at = t + 3.45; at < t + 4.9; at += period) strike(at, 1 - 0.6 * ((at - t - 3.45) / 1.45))
      // Each ring's last strike rings on, the hammer stopped.
      ring.gain.setTargetAtTime(0, t + 3, 0.12)
      ring.gain.setTargetAtTime(0, t + 4.9, 0.15)
    } },
  ]
}
