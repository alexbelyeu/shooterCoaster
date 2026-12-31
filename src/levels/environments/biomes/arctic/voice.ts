import type { AmbienceKit, WorldVoice } from '@/audio/arcade/ambience'

const ICE_CRACKS_S = [0, 0.009, 0.021, 0.028, 0.047] as const

/** Antarctica's gun, hit tick and kill accent (`WorldAmbience.voice`, #1445): drawn in its world's chunk, not the engine's `recipes.ts`. */
export function voice({ tone, hiss, fall, thump, puff, flecks, noise, playInstrument, note }: AmbienceKit): WorldVoice {
  return {
    // Glassy and light: a very high snap, a bright triangle zap, inharmonic glass partials and only a breath of low end.
    gun: {
      click: [hiss('highpass', 6500, 0.8, 0.0003, 0.003, 1)],
      body: [
        fall('triangle', 3400, 950, 0.05, 0.016, 0.6),
        tone('sine', 5300, 0.0005, 0.014, 0.3),
        tone('sine', 7450, 0.0005, 0.009, 0.2),
        tone('sine', 110, 0.001, 0.014, 0.4, 2, 0.008),
      ],
      // The Snowball: a soft heavy whump and the snow's crunch, nothing that rings.
      prize: [thump(96), puff('lowpass', 520, 0.002, 1), ...flecks('bandpass', 1900, 2)],
    },
    // Struck glass: high inharmonic partials.
    hit: [
      tone('sine', 4100, 0.0004, 0.02, 0.55),
      tone('sine', 6150, 0.0004, 0.012, 0.35),
      tone('sine', 8900, 0.0004, 0.008, 0.25),
    ],
    // Ice cracking (uneven crackles) and a celesta note on the third.
    kill(S, out, t, b) {
      ICE_CRACKS_S.forEach((dt, i) => noise(S, out, t + dt, { type: 'highpass', f: 2600 + i * 500, q: 0.9, a: 0.0002, tau: 0.004, peak: 0.9 - i * 0.12 }))
      playInstrument(S, out, 'celesta', t + 0.03, 0.15, note(b, 2, 2), 0.6)
    },
  }
}
