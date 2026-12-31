import type { AmbienceKit, WorldVoice } from '@/audio/arcade/ambience'

/** A worn record's crackle after the rimshot: [delay s, high-pass Hz], uneven. */
const CRACKLE = [[0.034, 4100], [0.061, 5600], [0.097, 3300], [0.13, 4900], [0.171, 3800], [0.214, 5900]] as const

/** The city's gun, hit tick and kill accent (`WorldAmbience.voice`, #1445): drawn in its world's chunk, not the engine's `recipes.ts`. */
export function voice({ tone, hiss, fall, ring, glide, flecks, F, noise, hitDrum }: AmbienceKit): WorldVoice {
  return {
    // Crushed and filtered: a band-limited tick, a muffled square zap and a narrow telephone-band crackle.
    gun: {
      click: [hiss('bandpass', 2800, 2.4, 0.0005, 0.003, 1)],
      body: [
        fall('square', 820, 150, 0.06, 0.018, 0.45),
        hiss('bandpass', 1500, 3, 0.001, 0.014, 0.45, 0.003),
        tone('sine', 55, 0.001, 0.022, 0.75, 2.5, 0.012),
      ],
      // The Live Wire: a spark jumping up, two close tones buzzing against each other, crackle.
      prize: [glide('sawtooth', 2600, 0.15, 0.4), ring('square', 1976, 0.2), ring('square', 2093, 0.2), ring('sawtooth', 100, 0.6), ...flecks('highpass', 6000, 2)],
    },
    // A filtered rim tick.
    hit: [
      tone('triangle', 1700, 0.0005, 0.008, 0.6),
      hiss('bandpass', 2400, 4, 0.0005, 0.007, 0.8),
    ],
    // A filtered rimshot snap and a vinyl-crackle glitch.
    kill(S, out, t) {
      const bp = F(S, 'bandpass', 2000, 1.2)
      bp.connect(out)
      hitDrum(S, bp, 'rim', t, 1)
      CRACKLE.forEach(([dt, f]) => noise(S, out, t + dt, { type: 'highpass', f, q: 0.7, a: 0.0002, tau: 0.0012, peak: 0.6 }))
      hitDrum(S, out, 'glitch', t + 0.05, 0.4)
    },
  }
}
