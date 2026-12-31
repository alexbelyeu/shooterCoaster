import type { AmbienceKit, WorldVoice } from '@/audio/arcade/ambience'

/** The volcano's gun, hit tick and kill accent (`WorldAmbience.voice`, #1445): drawn in its world's chunk, not the engine's `recipes.ts`. */
export function voice({ tone, hiss, fall, glide, puff, flecks, strike }: AmbienceKit): WorldVoice {
  return {
    // Heavy and gritty: a grinding transient, a low sawtooth fall, a deep sub and a hammer's metal ring.
    gun: {
      click: [hiss('bandpass', 1800, 0.7, 0.0005, 0.005, 1)],
      body: [
        fall('sawtooth', 620, 95, 0.07, 0.02, 0.7),
        tone('sine', 46, 0.001, 0.024, 0.95, 3, 0.012),
        tone('sine', 1260, 0.0005, 0.012, 0.22),
        tone('sine', 1830, 0.0005, 0.009, 0.16),
      ],
      // Wildfire: a gout of flame that swells after the strike, a low growl, embers cracking.
      prize: [puff('bandpass', 620, 0.014, 3), glide('sawtooth', 72, 3, 1), ...flecks('bandpass', 4200, 3)],
    },
    // Iron on iron, lower and denser than the tink.
    hit: [
      tone('triangle', 1240, 0.0005, 0.014, 0.55),
      tone('sine', 1770, 0.0005, 0.011, 0.4),
      tone('sine', 2950, 0.0005, 0.008, 0.3),
      hiss('bandpass', 3000, 1.2, 0.0005, 0.005, 0.5),
    ],
    // An anvil's clang and a burst of steam.
    kill(S, out, t) {
      strike([
        tone('sine', 940, 0.0005, 0.09, 0.45),
        tone('sine', 2590, 0.0005, 0.05, 0.3),
        tone('sine', 4120, 0.0005, 0.03, 0.2),
        hiss('highpass', 4800, 0.5, 0.025, 0.07, 0.5, 0.03),
      ], S, out, t)
    },
  }
}
