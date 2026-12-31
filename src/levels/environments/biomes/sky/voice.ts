import type { AmbienceKit, WorldVoice } from '@/audio/arcade/ambience'

/** The sky's gun, hit tick and kill accent (`WorldAmbience.voice`, #1445): drawn in its world's chunk, not the engine's `recipes.ts`. */
export function voice({ tone, hiss, thump, glide, puff, noise, playInstrument, note }: AmbienceKit): WorldVoice {
  return {
    // A flintlock: the flint's snap, a powder whoomph and a low boom.
    gun: {
      click: [hiss('highpass', 5200, 0.7, 0.0003, 0.002, 0.9)],
      body: [
        hiss('lowpass', 1300, 0.6, 0.002, 0.018, 0.95, 0.004),
        tone('sine', 50, 0.002, 0.022, 0.85, 2.6, 0.012, 0.004),
        hiss('bandpass', 3000, 1, 0.001, 0.01, 0.35, 0.004),
      ],
      // The Skyrocket: the fuse's fizz and a whistle climbing off a small thump.
      prize: [thump(150), glide('triangle', 3200, 0.4, 1), puff('bandpass', 3800, 0.004, 2)],
    },
    // A taut stay plucked by the round: a short twang and a timber knock.
    hit: [
      tone('sawtooth', 690, 0.0005, 0.014, 0.3, 1.08, 0.01),
      tone('sine', 1660, 0.0005, 0.01, 0.4),
      hiss('bandpass', 2600, 1.5, 0.0005, 0.005, 0.55),
    ],
    // A ship's bell on the tonic and a sail snapping in the wind.
    kill(S, out, t, b) {
      playInstrument(S, out, 'bell', t + 0.02, 0.2, note(b, 0, 1), 0.6)
      for (let i = 0; i < 2; i++) noise(S, out, t + i * 0.03, { type: 'bandpass', f: 1000 - i * 250, q: 0.8, a: 0.001, tau: 0.012, peak: 0.6 - i * 0.2 })
    },
  }
}
