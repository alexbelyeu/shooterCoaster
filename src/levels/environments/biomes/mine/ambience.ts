import type { AmbienceKit, WorldAmbienceDraw } from '@/audio/arcade/ambience'
import type { SynthCore } from '@/audio/scrim/synth'
import { sounds } from './sounds'
import { voice } from './voice'

/** Iron wheels over rail joints, far off: paired clacks with a rumble under them. Drawn here, not in the engine's kit, so only the worlds that use it download it (the shared JS budget). */
function railClatter({ F, noise, band }: AmbienceKit, S: SynthCore, out: AudioNode, t: number, d: number, peak: number) {
  const far = F(S, 'lowpass', 1400, 0.7)
  far.connect(out)
  const { gain } = band(S, far, t, t + d + 0.3, 'lowpass', 220, 0.8, 0)
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(peak * 0.6, t + d * 0.3)
  gain.gain.linearRampToValueAtTime(0, t + d)
  for (let at = t + 0.05; at < t + d - 0.1; at += 0.32) {
    for (const k of [0, 0.07])
      noise(S, far, at + k, {
        type: 'bandpass',
        f: 1100,
        q: 3,
        a: 0.001,
        tau: 0.012,
        peak: peak * Math.sin((Math.PI * (at - t)) / d),
      })
  }
}

/** A low groan of strained timber or ice: a saw wandering in pitch through a resonant band. */
function groan({ G, F, O, drift }: AmbienceKit, S: SynthCore, out: AudioNode, t: number, d: number, hz: number, bandHz: number, peak: number) {
  const g = G(S)
  const bp = F(S, 'bandpass', bandHz, 4)
  bp.connect(g).connect(out)
  g.gain.setValueAtTime(0, t)
  drift(g.gain, t + 0.05, t + d, peak * 0.3, peak, 0.04, 0.12)
  g.gain.setTargetAtTime(0, t + d, 0.05)
  const o = O(S, 'sawtooth', hz, t, t + d + 0.4)
  drift(o.frequency, t, t + d, hz * 0.8, hz * 1.3, 0.08, 0.25)
  o.connect(bp)
}

/** The mine's ambience (#1446, SOUND-BIBLE.md "World briefs"): drawn in its world's chunk, from the engine's kit. */
export const ambience: WorldAmbienceDraw = (kit) => {
  const { G, O, partial, drift, band } = kit
  return {
    // The shaft's low air; a drip, a timber's groan, a cart rattling far off.
    spec: {
      bedDb: 0,
      width: 0.5,
      detailEveryS: [3, 7],
      detailM: [30, 120],
    },
    bed(S, out, t0, t1) {
      band(S, out, t0, t1, 'bandpass', 85, 1.4, 0.5)
      for (const hz of [55, 55.6]) {
        const hum = G(S, 0.04)
        hum.connect(out)
        O(S, 'sine', hz, t0, t1).connect(hum)
      }
      drift(band(S, out, t0, t1, 'bandpass', 1200, 2, 0, 1.01).gain.gain, t0, t1, 0, 0.06, 1, 2.5)
    },
    details: [
      // A drip into a pool.
      (S, out, t) =>
        partial(S, out, t, 1500, {
          a: 0.001,
          tau: 0.06,
          peak: 0.6,
          bend: 0.55,
          bendTau: 0.015,
        }),
      (S, out, t) => groan(kit, S, out, t, 1.4, 55, 300, 0.6),
      (S, out, t) => railClatter(kit, S, out, t, 2, 0.8),
    ],
    sounds: sounds(kit),
    voice: voice(kit),
  }
}
