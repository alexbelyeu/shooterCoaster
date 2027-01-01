/**
 * The palette's instruments no shipped score, cue or recipe plays (#3328), so players never download them: only
 * `npm run audio:render` and the palette's tests load this. A score that wants one moves it back to `synth.ts`;
 * `scores.test.ts` fails until it does. From the Scrimshaw Jukebox (Apache-2.0), like `synth.ts`; `rain` is ours.
 */
import { adsr, DRUM, INST, ownedNote, tom, toolbox, vibrato, wave, WAVES, type Drum, type Instrument } from './synth'

const { G, F, O, noise, noiseSrc, partial } = toolbox
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))

const SPARE_WAVES: Record<string, number[]> = {
  oboe: [.5, 1, .85, .5, .36, .22, .15, .1, .06],
  bassoon: [.45, 1, .78, .56, .42, .3, .22, .14, .1, .06],
}

const SPARE_MELODIC: Record<string, Instrument> = {
  oboe: { rev: 0.3, level: 1.98, play(S, out, t, d, f, v, p) {
    const g = G(S); const lp = F(S, 'lowpass', Math.min(9000, 3800 * p.bright), 0.6)
    lp.connect(g).connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .03, dc: .2, s: .9, r: p.rel || .08, peak: v * .36 })
    const o = O(S, wave(S, 'oboe'), f, t, end, p); o.connect(lp)
    vibrato(S, t, end, [o], { rate: 5.5, depth: 8, delay: .25, rise: .3 })
  } },
  bassoon: { rev: 0.25, level: 1.72, play(S, out, t, d, f, v, p) {
    const g = G(S); const lp = F(S, 'lowpass', Math.min(6000, 1700 * p.bright), 0.7)
    lp.connect(g).connect(out)
    const end = adsr(g.gain, t, d, { a: p.att || .04, dc: .2, s: .85, r: p.rel || .08, peak: v * .45 })
    const o = O(S, wave(S, 'bassoon'), f, t, end, p); o.connect(lp)
    vibrato(S, t, end, [o], { rate: 5, depth: 5, delay: .35, rise: .3 })
  } },
  /** City rain held for the note: hiss banded at 4–12× the note, with droplets ticking through it. */
  rain: { rev: 0.4, level: 1.55, play: ownedNote((S, out, t, d, f, v, p) => {
    const amp = G(S); const hp = F(S, 'highpass', clamp(f * 4, 1500, 9000), .5); const lp = F(S, 'lowpass', clamp(f * 12, 4000, 14000) * p.bright, .5)
    hp.connect(lp).connect(amp).connect(out)
    const end = adsr(amp.gain, t, d, { a: p.att || Math.min(.4, d * .25), dc: .2, s: 1, r: p.rel || Math.min(.5, d * .25), peak: v * .25 })
    noiseSrc(S, t, end).connect(hp)
    const drops = Math.min(16, Math.floor(d / .15))
    // eslint-disable-next-line sc/no-math-random -- cosmetic: where each droplet falls
    for (let i = 0; i < drops; i++) noise(S, out, t + Math.random() * d, { f: f * (4 + Math.random() * 4), q: 6, tau: .004, peak: v * .05 })
  }) },
}

const SPARE_DRUMS: Record<string, Drum> = {
  clave: { rev: 0.25, level: 0.83, hit(S, out, t, v) {
    partial(S, out, t, 2450, { a: .001, tau: .022, peak: v * .6 })
    noise(S, out, t, { f: 2450, q: 8, tau: .01, peak: v * .2 })
  } },
  guiro: { rev: 0.15, level: 3.85, hit(S, out, t, v) {
    for (let i = 0; i < 10; i++) noise(S, out, t + i * .016, { f: 2900, q: 2, tau: .004, peak: v * .32 * (.55 + .45 * i / 9) })
  } },
  tomhi: { rev: 0.25, level: 0.83, hit(S, out, t, v) { tom(S, out, t, v, 182) } },
}

export const SPARE_MELODIC_INSTRUMENTS = Object.keys(SPARE_MELODIC)
export const SPARE_DRUM_INSTRUMENTS = Object.keys(SPARE_DRUMS)

/** Gives the synth the whole palette. */
export function addSpareInstruments(): void {
  Object.assign(WAVES, SPARE_WAVES)
  Object.assign(INST, SPARE_MELODIC)
  Object.assign(DRUM, SPARE_DRUMS)
}
