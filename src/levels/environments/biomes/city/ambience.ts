import type { WorldAmbienceDraw } from '@/audio/arcade/ambience'
import { sounds } from './sounds'
import { voice } from './voice'

/** The city's ambience (#1446, SOUND-BIBLE.md "World briefs"): drawn in its world's chunk, from the engine's kit. */
export const ambience: WorldAmbienceDraw = (kit) => {
  const { G, O, noise, playInstrument, rand, drift, band, muffle } = kit
  return {
    // Rain and traffic far below; a siren, a horn, tyres hissing past.
    spec: { bedDb: -5, width: 0.8, detailDb: -4, detailEveryS: [5, 10], detailM: [80, 220] },
    bed(S, out, t0, t1) {
      // Rain: a wide band of hiss, 2–10 kHz, with drops ticking through it.
      band(S, out, t0, t1, 'bandpass', 4500, 0.5, 0.35)
      for (let at = t0 + rand(0, 0.1); at < t1; at += rand(0.03, 0.18)) noise(S, out, at, { f: rand(2500, 7000), q: 6, a: 0.0005, tau: 0.004, peak: rand(0.1, 0.3) })
      const traffic = band(S, out, t0, t1, 'lowpass', 260, 0.8, 0, 0.991)
      drift(traffic.gain.gain, t0, t1, 0.35, 0.8, 1.5, 3)
    },
    details: [
      (S, out, t) => playInstrument(S, out, 'siren', t, 1.8, 76, 0.9),
      // A horn down the street.
      (S, out, t) => {
        const far = muffle(S, out, 1600)
        for (const at of [t, t + 0.3]) {
          const g = G(S)
          g.connect(far)
          g.gain.setValueAtTime(0, at)
          g.gain.linearRampToValueAtTime(0.4, at + 0.01)
          g.gain.setTargetAtTime(0, at + 0.2, 0.02)
          for (const hz of [349, 440]) O(S, 'square', hz, at, at + 0.4).connect(g)
        }
      },
      // Tyres hissing past on the wet street.
      (S, out, t) => {
        const { filter, gain } = band(S, out, t, t + 1.8, 'bandpass', 700, 1.2, 0)
        filter.frequency.setValueAtTime(600, t)
        filter.frequency.exponentialRampToValueAtTime(2600, t + 0.8)
        filter.frequency.exponentialRampToValueAtTime(700, t + 1.6)
        gain.gain.setValueAtTime(0, t)
        gain.gain.linearRampToValueAtTime(1, t + 0.8)
        gain.gain.linearRampToValueAtTime(0, t + 1.7)
      },
    ],
    sounds: sounds(kit),
    voice: voice(kit),
  }
}
