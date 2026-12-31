import type { AmbienceKit, WorldAmbienceDraw } from '@/audio/arcade/ambience'
import type { SynthCore } from '@/audio/scrim/synth'
import { sounds } from './sounds'
import { voice } from './voice'

// Drawn here, not in the engine's kit, so only the two worlds that use them download them (the shared JS budget).
/** Wood or rope under strain: a run of ticks speeding up, banded at `f`. */
function creak({ noise, rand }: AmbienceKit, S: SynthCore, out: AudioNode, t: number, d: number, f: number, peak: number) {
  for (let at = t, gap = 0.035; at < t + d; at += gap, gap = Math.max(0.006, gap * rand(0.86, 0.97))) {
    noise(S, out, at, { type: 'bandpass', f: f * rand(0.9, 1.1), q: 6, a: 0.0005, tau: 0.004, peak: peak * rand(0.6, 1) })
  }
}

/** A gull's cry: a reedy saw falling from `from` to `to` Hz. */
function gull({ G, F, O, perc }: AmbienceKit, S: SynthCore, out: AudioNode, t: number, d: number, from: number, to: number, peak: number) {
  const g = G(S)
  const bp = F(S, 'bandpass', 1800, 1.4)
  bp.connect(g).connect(out)
  const end = perc(g.gain, t, { a: 0.03, tau: d / 3, peak })
  const o = O(S, 'sawtooth', from, t, end)
  o.frequency.setValueAtTime(from, t)
  o.frequency.exponentialRampToValueAtTime(to, t + d)
  o.connect(bp)
}

/** The ocean's ambience (#1446, SOUND-BIBLE.md "World briefs"): drawn in its world's chunk, from the engine's kit. */
export const ambience: WorldAmbienceDraw = (kit) => {
  const { band } = kit
  return {
    // Surf washing in and out (the two voices half a loop apart: a wave each side); gulls, the rigging's creak.
    spec: { bedDb: 3, width: 0.8, detailDb: -1 },
    bed(S, out, t0, t1) {
      // One wave a loop (the second voice, half a loop on, brings the other side's): it gathers, breaks, and washes out.
      const surf = band(S, out, t0, t1, 'lowpass', 400, 0.6)
      const { filter, gain } = surf
      const w = t0 + 0.3
      filter.frequency.setValueAtTime(350, w)
      for (const [hz, at] of [[2600, 2], [500, 5.2]]) filter.frequency.exponentialRampToValueAtTime(hz, w + at)
      gain.gain.setValueAtTime(0.15, w)
      gain.gain.linearRampToValueAtTime(1, w + 2.1)
      gain.gain.exponentialRampToValueAtTime(0.15, w + 5.2)
      band(S, out, t0, t1, 'bandpass', 160, 1, 0.3, 0.993)
    },
    details: [
      (S, out, t) => {
        for (let k = 0; k < 3; k++) gull(kit, S, out, t + k * 0.32, 0.22, 2100, 1250, 0.6)
      },
      (S, out, t) => gull(kit, S, out, t, 0.7, 1900, 1100, 0.6),
      (S, out, t) => creak(kit, S, out, t, 0.7, 850, 0.6),
    ],
    sounds: sounds(kit),
    voice: voice(kit),
  }
}
