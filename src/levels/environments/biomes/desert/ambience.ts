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

/** The desert's ambience (#1446, SOUND-BIBLE.md "World briefs"): drawn in its world's chunk, from the engine's kit. */
export const ambience: WorldAmbienceDraw = (kit) => {
  const { drift, band } = kit
  return {
    // Wind over sand in gusts; a hawk's cry far up, a sand hiss, a rattlesnake's buzz.
    spec: { bedDb: -2, width: 0.7, detailDb: 0, detailEveryS: [6, 12], detailM: [100, 220] },
    bed(S, out, t0, t1) {
      const gust = band(S, out, t0, t1, 'bandpass', 600, 3)
      drift(gust.filter.frequency, t0, t1, 320, 1100, 0.8, 2)
      drift(gust.gain.gain, t0, t1, 0.25, 1, 1, 2.5)
      band(S, out, t0, t1, 'lowpass', 220, 0.7, 0.3, 0.987)
      drift(band(S, out, t0, t1, 'highpass', 5000, 0.7, 0, 1.011).gain.gain, t0, t1, 0, 0.12, 0.6, 1.6)
    },
    details: [
      // A hawk's "kee-eeer" far up.
      (S, out, t) => whistle(kit, S, out, t, 1, 2700, 1600, 0.6, 'triangle'),
      // A gust lifting sand.
      (S, out, t) => {
        const { filter, gain } = band(S, out, t, t + 1.8, 'bandpass', 2000, 1.5, 0)
        filter.frequency.setValueAtTime(1800, t)
        filter.frequency.exponentialRampToValueAtTime(6000, t + 0.8)
        filter.frequency.exponentialRampToValueAtTime(2200, t + 1.6)
        gain.gain.setValueAtTime(0, t)
        gain.gain.linearRampToValueAtTime(1, t + 0.7)
        gain.gain.linearRampToValueAtTime(0, t + 1.7)
      },
      // A rattlesnake's buzz.
      (S, out, t) => {
        const { gain } = band(S, out, t, t + 1.3, 'highpass', 4500, 0.7, 0)
        pulsed(kit, S, gain, out, 'square', 55, t, t + 1.3)
        gain.gain.setValueAtTime(0, t)
        gain.gain.linearRampToValueAtTime(0.6, t + 0.1)
        gain.gain.setTargetAtTime(0, t + 0.9, 0.12)
      },
    ],
  }
}
