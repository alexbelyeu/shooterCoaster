/**
 * Each world's ambience (#1446), drawn from noise and the synth's own helpers: the bed, one loop of `AMBIENCE_LOOP_S`
 * the bake folds over its start through an equal-power crossfade, and `AMBIENCE_DETAILS` one-shots the engine places
 * around the rider (`AMBIENCE` in `sfxDesign.ts` has the levels and the schedule). Briefs: SOUND-BIBLE.md "World briefs".
 */
import type { BiomeType } from '@/types/level'
import { AMBIENCE_DETAILS, AMBIENCE_LOOP_S, AMBIENCE_XFADE_S } from '../ambience'
import { hitDrum, playInstrument, toolbox, type SynthCore } from '../scrim/synth'
import type { Recipe } from './recipes'

const { G, F, O, perc, partial, noise, noiseSrc } = toolbox

type Draw = (S: SynthCore, out: AudioNode, t0: number, t1: number) => void

// eslint-disable-next-line sc/no-math-random -- the bake seeds Math.random while a recipe runs (bake.ts `seeded`)
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo)

/** Random linear ramps on `param` between `lo` and `hi`, a new target every `minS`–`maxS`, from `t0` to `t1`. */
function drift(param: AudioParam, t0: number, t1: number, lo: number, hi: number, minS: number, maxS: number) {
  param.setValueAtTime(rand(lo, hi), t0)
  for (let t = t0 + rand(minS, maxS); t < t1; t += rand(minS, maxS)) param.linearRampToValueAtTime(rand(lo, hi), t)
}

/** Noise through one filter into a gain, the bed's building block; the rate keeps layers off the 3 s noise buffer's period. */
function band(S: SynthCore, out: AudioNode, t0: number, t1: number, type: BiquadFilterType, f: number, q: number, level = 0, rate = 1) {
  const src = noiseSrc(S, t0, t1)
  src.playbackRate.value = rate
  const filter = F(S, type, f, q)
  const gain = G(S, level)
  src.connect(filter).connect(gain).connect(out)
  return { filter, gain }
}

/** Reroutes `from` into `to` through a gain pulsing between 0 and 1 at `hz` (a cicada's or a rattle's buzz). */
function pulsed(S: SynthCore, from: AudioNode, to: AudioNode, type: OscillatorType, hz: number, t0: number, t1: number) {
  const gate = G(S, 0.5)
  from.disconnect()
  from.connect(gate).connect(to)
  O(S, type, hz, t0, t1).connect(G(S, 0.5)).connect(gate.gain)
}

/** Voices babbling: noise through the vowel formants, each band's level flickering at syllable rate. */
function babble(S: SynthCore, out: AudioNode, t0: number, t1: number, level: number, syllableS: number) {
  ;[[320, 3], [750, 4], [1250, 5], [2500, 6]].forEach(([f, q], i) => {
    const { gain } = band(S, out, t0, t1, 'bandpass', f, q, 0, 1 + i * 0.013)
    drift(gain.gain, t0, t1, 0, level / (1 + i * 0.4), syllableS * 0.5, syllableS * 1.5)
  })
}

/** Wood or rope under strain: a run of ticks speeding up, banded at `f`. */
function creak(S: SynthCore, out: AudioNode, t: number, d: number, f: number, peak: number) {
  for (let at = t, gap = 0.035; at < t + d; at += gap, gap = Math.max(0.006, gap * rand(0.86, 0.97))) {
    noise(S, out, at, { type: 'bandpass', f: f * rand(0.9, 1.1), q: 6, a: 0.0005, tau: 0.004, peak: peak * rand(0.6, 1) })
  }
}

/** A gull's cry: a reedy saw falling from `from` to `to` Hz. */
function gull(S: SynthCore, out: AudioNode, t: number, d: number, from: number, to: number, peak: number) {
  const g = G(S)
  const bp = F(S, 'bandpass', 1800, 1.4)
  bp.connect(g).connect(out)
  const end = perc(g.gain, t, { a: 0.03, tau: d / 3, peak })
  const o = O(S, 'sawtooth', from, t, end)
  o.frequency.setValueAtTime(from, t)
  o.frequency.exponentialRampToValueAtTime(to, t + d)
  o.connect(bp)
}

/** A whistled glide with a little vibrato (a hawk, a bird). */
function whistle(S: SynthCore, out: AudioNode, t: number, d: number, from: number, to: number, peak: number, type: OscillatorType = 'sine') {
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

/** A low groan of strained timber or ice: a saw wandering in pitch through a resonant band. */
function groan(S: SynthCore, out: AudioNode, t: number, d: number, hz: number, bandHz: number, peak: number) {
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

/** Iron wheels over rail joints, far off: paired clacks with a rumble under them. */
function railClatter(S: SynthCore, out: AudioNode, t: number, d: number, peak: number) {
  const far = F(S, 'lowpass', 1400, 0.7)
  far.connect(out)
  const { gain } = band(S, far, t, t + d + 0.3, 'lowpass', 220, 0.8, 0)
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(peak * 0.6, t + d * 0.3)
  gain.gain.linearRampToValueAtTime(0, t + d)
  for (let at = t + 0.05; at < t + d - 0.1; at += 0.32) {
    for (const k of [0, 0.07]) noise(S, far, at + k, { type: 'bandpass', f: 1100, q: 3, a: 0.001, tau: 0.012, peak: peak * Math.sin((Math.PI * (at - t)) / d) })
  }
}

const BEDS: Record<BiomeType, Draw> = {
  themePark(S, out, t0, t1) {
    babble(S, out, t0, t1, 0.5, 0.18)
    band(S, out, t0, t1, 'lowpass', 700, 0.7, 0.18, 0.991)
  },
  desert(S, out, t0, t1) {
    const gust = band(S, out, t0, t1, 'bandpass', 600, 3)
    drift(gust.filter.frequency, t0, t1, 320, 1100, 0.8, 2)
    drift(gust.gain.gain, t0, t1, 0.25, 1, 1, 2.5)
    band(S, out, t0, t1, 'lowpass', 220, 0.7, 0.3, 0.987)
    drift(band(S, out, t0, t1, 'highpass', 5000, 0.7, 0, 1.011).gain.gain, t0, t1, 0, 0.12, 0.6, 1.6)
  },
  ocean(S, out, t0, t1) {
    // One wave a loop (the second voice, half a loop on, brings the other side's): it gathers, breaks, and washes out.
    const surf = band(S, out, t0, t1, 'lowpass', 400, 0.6)
    const { filter, gain } = surf
    const w = t0 + 0.3
    filter.frequency.setValueAtTime(350, w)
    filter.frequency.exponentialRampToValueAtTime(2600, w + 2)
    filter.frequency.exponentialRampToValueAtTime(500, w + 5.2)
    gain.gain.setValueAtTime(0.15, w)
    gain.gain.linearRampToValueAtTime(1, w + 2.1)
    gain.gain.exponentialRampToValueAtTime(0.15, w + 5.2)
    band(S, out, t0, t1, 'bandpass', 160, 1, 0.3, 0.993)
  },
  arctic(S, out, t0, t1) {
    for (const [lo, hi, rate] of [[340, 620, 1], [480, 820, 1.017]]) {
      const howl = band(S, out, t0, t1, 'bandpass', lo, 10, 0, rate)
      drift(howl.filter.frequency, t0, t1, lo, hi, 0.9, 2)
      drift(howl.gain.gain, t0, t1, 0.3, 1.4, 0.8, 1.8)
    }
    band(S, out, t0, t1, 'highpass', 3500, 0.7, 0.05, 0.989)
  },
  volcanic(S, out, t0, t1) {
    drift(band(S, out, t0, t1, 'bandpass', 95, 1.2, 0.7).gain.gain, t0, t1, 0.4, 0.7, 0.8, 1.8)
    drift(band(S, out, t0, t1, 'highpass', 6000, 0.7, 0, 1.013).gain.gain, t0, t1, 0, 0.05, 0.5, 1.4)
    for (let at = t0 + rand(0.1, 0.5); at < t1 - 0.3; at += rand(0.3, 0.9)) {
      partial(S, out, at, rand(70, 150), { a: 0.004, tau: 0.05, peak: rand(0.15, 0.35), bend: 0.6, bendTau: 0.03 })
    }
  },
  gym(S, out, t0, t1) {
    band(S, out, t0, t1, 'lowpass', 500, 0.7, 0.25)
    babble(S, out, t0, t1, 0.3, 0.3)
  },
  city(S, out, t0, t1) {
    // Rain: a wide band of hiss, 2–10 kHz, with drops ticking through it.
    band(S, out, t0, t1, 'bandpass', 4500, 0.5, 0.35)
    for (let at = t0 + rand(0, 0.1); at < t1; at += rand(0.03, 0.18)) noise(S, out, at, { f: rand(2500, 7000), q: 6, a: 0.0005, tau: 0.004, peak: rand(0.1, 0.3) })
    const traffic = band(S, out, t0, t1, 'lowpass', 260, 0.8, 0, 0.991)
    drift(traffic.gain.gain, t0, t1, 0.35, 0.8, 1.5, 3)
  },
  jungle(S, out, t0, t1) {
    // Cicadas: a high band pulsing at 45 Hz, swelling in and out.
    const cicada = band(S, out, t0, t1, 'bandpass', 5600, 4, 0)
    pulsed(S, cicada.gain, out, 'sine', 45, t0, t1)
    drift(cicada.gain.gain, t0, t1, 0.05, 0.4, 0.8, 2)
    // Crickets: three-chirp groups.
    for (let at = t0 + 0.1; at < t1 - 0.2; at += rand(0.5, 0.8)) for (let k = 0; k < 3; k++) partial(S, out, at + k * 0.045, 4300, { a: 0.003, tau: 0.008, peak: 0.12 })
    // The waterfall: broad and steady.
    band(S, out, t0, t1, 'lowpass', 1400, 0.6, 0.4, 0.993)
  },
  sky(S, out, t0, t1) {
    const air = band(S, out, t0, t1, 'bandpass', 2400, 0.8)
    drift(air.gain.gain, t0, t1, 0.15, 0.6, 0.8, 2)
    const whoosh = band(S, out, t0, t1, 'bandpass', 350, 1.5, 0, 1.012)
    drift(whoosh.filter.frequency, t0, t1, 220, 520, 1, 2.4)
    drift(whoosh.gain.gain, t0, t1, 0.2, 0.7, 1, 2.2)
  },
  mine(S, out, t0, t1) {
    band(S, out, t0, t1, 'bandpass', 85, 1.4, 0.5)
    for (const hz of [55, 55.6]) {
      const hum = G(S, 0.04)
      hum.connect(out)
      O(S, 'sine', hz, t0, t1).connect(hum)
    }
    drift(band(S, out, t0, t1, 'bandpass', 1200, 2, 0, 1.01).gain.gain, t0, t1, 0, 0.06, 1, 2.5)
  },
}

/** Three a biome, each at most `DETAIL_S`. */
const DETAILS: Record<BiomeType, readonly Draw[]> = {
  themePark: [
    // A cheer off a ride.
    (S, out, t) => {
      const swell = G(S)
      swell.connect(out)
      swell.gain.setValueAtTime(0, t)
      swell.gain.linearRampToValueAtTime(1, t + 0.35)
      swell.gain.setTargetAtTime(0, t + 0.6, 0.35)
      babble(S, swell, t, t + 2, 1, 0.07)
    },
    (S, out, t) => railClatter(S, out, t, 1.8, 1),
    // A bell rung far off.
    (S, out, t) => {
      for (const [f, peak] of [[1318, 0.5], [2637, 0.25], [3520, 0.15]]) partial(S, out, t, f, { a: 0.001, tau: 0.35, peak })
    },
  ],
  desert: [
    // A hawk's "kee-eeer" far up.
    (S, out, t) => whistle(S, out, t, 1, 2700, 1600, 0.6, 'triangle'),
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
      pulsed(S, gain, out, 'square', 55, t, t + 1.3)
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(0.6, t + 0.1)
      gain.gain.setTargetAtTime(0, t + 0.9, 0.12)
    },
  ],
  ocean: [
    (S, out, t) => {
      for (let k = 0; k < 3; k++) gull(S, out, t + k * 0.32, 0.22, 2100, 1250, 0.6)
    },
    (S, out, t) => gull(S, out, t, 0.7, 1900, 1100, 0.6),
    (S, out, t) => creak(S, out, t, 0.7, 850, 0.6),
  ],
  arctic: [
    (S, out, t) => groan(S, out, t, 1.3, 70, 420, 0.6),
    // A crack running through the ice: a snap and its singing ring.
    (S, out, t) => {
      noise(S, out, t, { type: 'highpass', f: 2000, q: 0.7, a: 0.0005, tau: 0.015, peak: 0.8 })
      partial(S, out, t, 1900, { a: 0.001, tau: 0.18, peak: 0.4, bend: 1.7, bendTau: 0.06 })
      partial(S, out, t + 0.01, 3100, { a: 0.001, tau: 0.1, peak: 0.25, bend: 1.5, bendTau: 0.05 })
    },
    // A far shelf settling: a crack and a long low rumble.
    (S, out, t) => {
      noise(S, out, t, { type: 'bandpass', f: 1200, q: 1, a: 0.001, tau: 0.02, peak: 0.5 })
      noise(S, out, t, { type: 'lowpass', f: 260, q: 0.8, a: 0.02, tau: 0.45, peak: 1 })
    },
  ],
  volcanic: [
    (S, out, t) => {
      const { gain } = band(S, out, t, t + 1.8, 'highpass', 3200, 0.7, 0)
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(0.7, t + 0.15)
      gain.gain.setTargetAtTime(0, t + 0.5, 0.35)
    },
    // A machine's stomp far off: two blows and the clank of iron.
    (S, out, t) => {
      const far = F(S, 'lowpass', 900, 0.7)
      far.connect(out)
      for (const at of [t, t + 0.45]) {
        hitDrum(S, far, 'kick', at, 1)
        partial(S, far, at + 0.01, 310, { type: 'triangle', a: 0.001, tau: 0.08, peak: 0.4 })
      }
    },
    // A big lava bubble.
    (S, out, t) => {
      partial(S, out, t, 120, { a: 0.01, tau: 0.12, peak: 0.8, bend: 0.5, bendTau: 0.06 })
      noise(S, out, t + 0.05, { type: 'lowpass', f: 400, q: 1, a: 0.005, tau: 0.08, peak: 0.6 })
    },
  ],
  gym: [
    // A boombox across the hall: one bar of a beat, muffled.
    (S, out, t) => {
      const far = F(S, 'lowpass', 800, 0.7)
      far.connect(out)
      const beat = 0.35
      ;['kick', 'snare', 'kick', 'kick', 'snare'].forEach((drum, i) => hitDrum(S, far, drum, t + [0, 1, 2, 2.5, 3][i] * beat, 0.8))
    },
    // A carabiner's clink.
    (S, out, t) => {
      for (const at of [t, t + 0.11]) for (const [f, peak] of [[3200, 0.4], [4700, 0.3], [6100, 0.2]]) partial(S, out, at, f * rand(0.97, 1.03), { a: 0.0005, tau: 0.04, peak })
    },
    // A climber dropping onto the mats.
    (S, out, t) => {
      partial(S, out, t, 62, { a: 0.003, tau: 0.09, peak: 0.9 })
      noise(S, out, t, { type: 'lowpass', f: 300, q: 0.7, a: 0.002, tau: 0.06, peak: 0.8 })
      noise(S, out, t + 0.02, { type: 'bandpass', f: 1500, q: 0.8, a: 0.01, tau: 0.08, peak: 0.25 })
    },
  ],
  city: [
    (S, out, t) => playInstrument(S, out, 'siren', t, 1.8, 76, 0.9),
    // A horn down the street.
    (S, out, t) => {
      const far = F(S, 'lowpass', 1600, 0.7)
      far.connect(out)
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
  jungle: [
    (S, out, t) => {
      for (let k = 0; k < 8; k++) whistle(S, out, t + k * 0.07, 0.05, 2800, 3700, 0.4)
    },
    (S, out, t) => {
      whistle(S, out, t, 0.35, 1900, 2500, 0.5)
      whistle(S, out, t + 0.45, 0.5, 2300, 1800, 0.5)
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
        pulsed(S, voice, bp, 'square', 26, at, at + 0.5)
      }
    },
  ],
  sky: [
    // Gulls far below.
    (S, out, t) => {
      const far = F(S, 'lowpass', 1500, 0.7)
      far.connect(out)
      gull(S, far, t, 0.5, 1900, 1150, 0.6)
      gull(S, far, t + 0.7, 0.25, 2000, 1300, 0.5)
    },
    (S, out, t) => creak(S, out, t, 0.9, 600, 0.6),
    // A sail snapping full.
    (S, out, t) => {
      noise(S, out, t, { type: 'bandpass', f: 1100, q: 0.8, a: 0.001, tau: 0.035, peak: 1 })
      for (let k = 1; k < 6; k++) noise(S, out, t + k * 0.05, { type: 'bandpass', f: 900, q: 1, a: 0.001, tau: 0.015, peak: 0.4 / k })
    },
  ],
  mine: [
    // A drip into a pool.
    (S, out, t) => partial(S, out, t, 1500, { a: 0.001, tau: 0.06, peak: 0.6, bend: 0.55, bendTau: 0.015 }),
    (S, out, t) => groan(S, out, t, 1.4, 55, 300, 0.6),
    (S, out, t) => railClatter(S, out, t, 2, 0.8),
  ],
}

const DETAIL_S = 2.2

/** Ambience keeps out of the kick and bass: nothing under ~50 Hz, steeper than the bake's own 32 Hz high-pass. */
function clearLows(S: SynthCore, out: AudioNode): AudioNode {
  const hp = F(S, 'highpass', 55, 0.7)
  hp.connect(out)
  return hp
}

/** Faded in, held, and faded out past the loop's end, both equal power: the bake folds the fade-out over the fade-in. */
function loopEnvelope(S: SynthCore, out: AudioNode, t: number): GainNode {
  const env = G(S, 0)
  env.connect(out)
  const n = 32
  const up = new Float32Array(n)
  const down = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    up[i] = Math.sin(((i / (n - 1)) * Math.PI) / 2)
    down[i] = Math.cos(((i / (n - 1)) * Math.PI) / 2)
  }
  env.gain.setValueCurveAtTime(up, t, AMBIENCE_XFADE_S)
  env.gain.setValueCurveAtTime(down, t + AMBIENCE_LOOP_S, AMBIENCE_XFADE_S)
  return env
}

export const AMBIENCE_RECIPES: readonly Recipe[] = [
  // Silence after the crossfade, past the bake's own fade at the slot's end, so only the envelope shapes the seam.
  { id: 'ambience', when: (b) => b.ambience, lengthS: () => AMBIENCE_LOOP_S + AMBIENCE_XFADE_S + 0.5, loopS: () => AMBIENCE_LOOP_S, render(S, out, t, b) {
    BEDS[b.biome](S, loopEnvelope(S, clearLows(S, out), t), t, t + AMBIENCE_LOOP_S + AMBIENCE_XFADE_S)
  } },
  { id: 'ambience.detail', when: (b) => b.ambience, variants: AMBIENCE_DETAILS, lengthS: () => DETAIL_S, render(S, out, t, b, variant) {
    DETAILS[b.biome][variant](S, clearLows(S, out), t, t + DETAIL_S)
  } },
]
