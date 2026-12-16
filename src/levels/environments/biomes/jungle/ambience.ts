import type { AmbienceKit, WorldAmbienceDraw } from '@/audio/arcade/ambience'
import type { SynthCore } from '@/audio/scrim/synth'

// Drawn here, not in the engine's kit, so only the two worlds that use them download them (the shared JS budget).
/** Reroutes `from` into `to` through a gain pulsing between 0 and 1 at `hz` (a cicada's or a rattle's buzz). */
function pulsed({ G, O }: AmbienceKit, S: SynthCore, from: AudioNode, to: AudioNode, type: OscillatorType, hz: number, t0: number, t1: number) {
  const gate = G(S, 0.5)
  from.disconnect()
  from.connect(gate).connect(to)
  O(S, type, hz, t0, t1).connect(G(S, 0.5)).connect(gate.gain)
}

/** A whistled glide with a little vibrato (a hawk, a bird). */
function whistle({ G, O }: AmbienceKit, S: SynthCore, out: AudioNode, t: number, d: number, from: number, to: number, peak: number, type: OscillatorType = 'sine') {
  const g = G(S)
  g.connect(out)
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(peak, t + Math.min(0.05, d / 4))
  g.gain.setTargetAtTime(0, t + d * 0.6, d / 5)
  const o = O(S, type, from, t, t + d * 1.6)
  o.frequency.setValueAtTime(from, t)
  o.frequency.exponentialRampToValueAtTime(to, t + d)
  const lfo = O(S, 'sine', 9, t, t + d * 1.6)
  lfo.connect(G(S, from * 0.012)).connect(o.frequency)
  o.connect(g)
}

/** The jungle's ambience (#1446, SOUND-BIBLE.md "World briefs"): drawn in its world's chunk, from the engine's kit. */
export const ambience: WorldAmbienceDraw = (kit) => {
  const { G, F, O, partial, rand, drift, band } = kit
  return {
    // Insects and the waterfall; birds calling, a frog.
    spec: { bedDb: -4, width: 0.8, detailDb: -1, detailEveryS: [3, 7], detailM: [40, 140] },
    bed(S, out, t0, t1) {
      // Cicadas: a high band pulsing at 45 Hz, swelling in and out.
      const cicada = band(S, out, t0, t1, 'bandpass', 5600, 4, 0)
      pulsed(kit, S, cicada.gain, out, 'sine', 45, t0, t1)
      drift(cicada.gain.gain, t0, t1, 0.05, 0.4, 0.8, 2)
      // Crickets: three-chirp groups.
      for (let at = t0 + 0.1; at < t1 - 0.2; at += rand(0.5, 0.8)) for (let k = 0; k < 3; k++) partial(S, out, at + k * 0.045, 4300, { a: 0.003, tau: 0.008, peak: 0.12 })
      // The waterfall: broad and steady.
      band(S, out, t0, t1, 'lowpass', 1400, 0.6, 0.4, 0.993)
    },
    details: [
      (S, out, t) => {
        for (let k = 0; k < 8; k++) whistle(kit, S, out, t + k * 0.07, 0.05, 2800, 3700, 0.4)
      },
      (S, out, t) => {
        whistle(kit, S, out, t, 0.35, 1900, 2500, 0.5)
        whistle(kit, S, out, t + 0.45, 0.5, 2300, 1800, 0.5)
      },
      // A frog's croak, twice.
      (S, out, t) => {
        for (const at of [t, t + 0.6]) {
          const g = G(S)
          const bp = F(S, 'bandpass', 650, 3)
          bp.connect(g).connect(out)
          g.gain.setValueAtTime(0, at)
          g.gain.linearRampToValueAtTime(0.7, at + 0.03)
          g.gain.setTargetAtTime(0, at + 0.3, 0.04)
          const voice = G(S, 1)
          O(S, 'sawtooth', 140, at, at + 0.5).connect(voice)
          pulsed(kit, S, voice, bp, 'square', 26, at, at + 0.5)
        }
      },
    ],
  }
}
