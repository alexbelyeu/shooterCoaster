import type { AmbienceKit } from '@/audio/arcade/ambience'
import type { Recipe } from '@/audio/arcade/recipes'

/** Sky Harbour's own SFX (`WorldAmbience.sounds`): drawn in its world's chunk, not the engine's `recipes.ts`, so the shared JS doesn't carry them. */
export function sounds({ G, F, partial, noise, noiseSrc, hiss, miss }: AmbienceKit): readonly Recipe[] {
  return [
    // A miss (#2657). The cloud sea: a breath with no edge to it.
    miss(hiss('bandpass', 850, 0.5, 0.022, 0.024, 0.9), hiss('lowpass', 420, 0.7, 0.03, 0.02, 0.5)),
    // The clouds part (#1400): a roar of wind through a band of noise swept up and back down as the cloud sea tears, and a
    // pressure drop under it, a low sine falling away with a rumble of low noise.
    { id: 'cloudTear', lengthS: () => 3.6, render(S, out, t) {
      const roar = F(S, 'bandpass', 280, 0.9)
      const amp = G(S)
      roar.connect(amp).connect(out)
      roar.frequency.setValueAtTime(280, t)
      roar.frequency.exponentialRampToValueAtTime(1500, t + 1.1)
      roar.frequency.exponentialRampToValueAtTime(420, t + 3.4)
      amp.gain.setValueAtTime(0, t)
      amp.gain.linearRampToValueAtTime(0.8, t + 0.8)
      amp.gain.setTargetAtTime(0, t + 1.3, 0.6)
      noiseSrc(S, t, t + 3.6).connect(roar)
      partial(S, out, t, 34, { a: 0.2, tau: 0.9, peak: 0.7, bend: 2.2, bendTau: 0.7 })
      noise(S, out, t, { type: 'lowpass', f: 110, q: 0.7, a: 0.35, tau: 0.8, peak: 0.9 })
    } },
  ]
}
