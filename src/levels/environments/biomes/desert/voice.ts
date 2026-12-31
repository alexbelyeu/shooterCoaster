import type { AmbienceKit, WorldVoice } from '@/audio/arcade/ambience'

/** The desert's gun, hit tick and kill accent (`WorldAmbience.voice`, #1445): drawn in its world's chunk, not the engine's `recipes.ts`. */
export function voice({ tone, hiss, glide, flecks, partial, hitDrum, playInstrument, note }: AmbienceKit): WorldVoice {
  return {
    // A six-gun: a hard crack, a wooden bark, a thin ricochet whine falling off it.
    gun: {
      click: [hiss('highpass', 2400, 0.9, 0.0003, 0.004, 1)],
      body: [
        hiss('bandpass', 950, 2.2, 0.0008, 0.012, 0.85, 0.002),
        tone('sine', 72, 0.001, 0.02, 0.75, 2.6, 0.01),
        tone('triangle', 2300, 0.002, 0.018, 0.22, 1.45, 0.03, 0.012),
      ],
      // The Sidewinder: a rattlesnake's rattle over a slither down.
      prize: [glide('triangle', 420, 3, 0.7), ...flecks('bandpass', 3400, 3)],
    },
    // A ricochet's falling ping.
    hit: [
      hiss('highpass', 4500, 0.7, 0.0003, 0.003, 0.6),
      tone('triangle', 2500, 0.001, 0.018, 0.6, 1.6, 0.02),
    ],
    // A wood crack, a twang pluck on the tonic and a ricochet ping off a rock.
    kill(S, out, t, b) {
      hitDrum(S, out, 'block', t, 1)
      playInstrument(S, out, 'guitar', t + 0.015, 0.2, note(b, 0, 0), 0.6)
      partial(S, out, t + 0.03, 3300, { type: 'triangle', a: 0.001, tau: 0.04, peak: 0.4, bend: 1.5, bendTau: 0.05 })
    },
  }
}
