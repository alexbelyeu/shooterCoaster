import type { AmbienceKit, WorldVoice } from '@/audio/arcade/ambience'

/** The ocean's gun, hit tick and kill accent (`WorldAmbience.voice`, #1445): drawn in its world's chunk, not the engine's `recipes.ts`. */
export function voice({ tone, hiss, fall, thump, ring, glide, F, hitDrum }: AmbienceKit): WorldVoice {
  return {
    // A wet bloop: a rising sine bubble over a soft square drop.
    gun: {
      click: [hiss('highpass', 4200, 0.6, 0.0005, 0.002, 0.7)],
      body: [
        tone('sine', 420, 0.001, 0.02, 0.85, 0.4, 0.012),
        fall('square', 760, 210, 0.05, 0.016, 0.3),
        tone('sine', 62, 0.001, 0.022, 0.7, 2.4, 0.01),
        hiss('bandpass', 1300, 1.6, 0.002, 0.012, 0.25, 0.006),
      ],
      // The Harpoon: the launcher's thunk, the bolt's steel ring, the rope zipping out after it.
      prize: [thump(88), ring('sine', 1175), ring('sine', 1890), glide('sawtooth', 1500, 0.3, 0.25)],
    },
    // A drop into water: a sine rising fast.
    hit: [
      tone('sine', 1900, 0.0008, 0.016, 0.7, 0.45, 0.008),
      hiss('highpass', 6000, 0.5, 0.0005, 0.003, 0.3),
    ],
    // A rim click thrown into the echo on the sixteenth, twice, each throw darker.
    kill(S, out, t, b) {
      for (let i = 0; i < 3; i++) {
        const lp = F(S, 'lowpass', 5000 / (i + 1), 0.7)
        lp.connect(out)
        hitDrum(S, lp, 'rim', t + (i * b.beatS) / 4, 0.9 * Math.pow(0.5, i))
      }
    },
  }
}
