/** The arcade SFX drawn with the score engine's own instruments; musical ones in scale degrees of the level score's key. */
import type { BiomeType } from '@/types/level'
import { keyNote, WHISTLE_LENGTHS_S, FIREWORK_SFX, DUNE_SLIP_SOUND, type ArcadeSoundId, type KillSound, type MusicKey } from '../sfxDesign'
import { createRng } from '@/utils/rng'
import { hitDrum, playInstrument, toolbox, type SynthCore } from '../scrim/synth'

const { G, F, O, perc, partial, noise, noiseSrc } = toolbox

export interface BakeSpec {
  key: MusicKey
  beatS: number
  beats: number
  biome: BiomeType
  boss: boolean
  fireworks: boolean
  /** The level has the Barker's Call (`LevelConfig.barkerCall`). */
  barker: boolean
  /** The level has a dune slip (a `slip` wave, #1364). */
  duneSlip: boolean
}

export interface Recipe {
  id: ArcadeSoundId
  /** At most; the bake fades it shut there and trims the silence. */
  lengthS: (b: BakeSpec, variant: number) => number
  render: (S: SynthCore, out: AudioNode, t: number, b: BakeSpec, variant: number) => void
  variants?: number
  loopS?: (b: BakeSpec) => number
  when?: (b: BakeSpec) => boolean
}

function chord(S: SynthCore, out: AudioNode, inst: string, t: number, d: number, b: BakeSpec, degrees: readonly number[], octave: number, vel: number) {
  const v = vel / Math.sqrt(degrees.length)
  for (const deg of degrees) playInstrument(S, out, inst, t, d, keyNote(b.key, deg, octave), v)
}

function run(S: SynthCore, out: AudioNode, inst: string, t: number, stepS: number, d: number, b: BakeSpec, degrees: readonly number[], octave: number, vel: number) {
  degrees.forEach((deg, i) => playInstrument(S, out, inst, t + i * stepS, d, keyNote(b.key, deg, octave), vel * (0.8 + 0.2 * (i / degrees.length))))
}

function zap(S: SynthCore, out: AudioNode, t: number, type: OscillatorType, fromHz: number, toHz: number, sweepS: number, tau: number, peak: number) {
  const g = G(S)
  const lp = F(S, 'lowpass', 6000, 0.8)
  lp.connect(g).connect(out)
  const end = perc(g.gain, t, { a: 0.001, tau, peak })
  const o = O(S, type, fromHz, t, end)
  o.frequency.setValueAtTime(fromHz, t)
  o.frequency.exponentialRampToValueAtTime(toHz, t + sweepS)
  lp.frequency.setValueAtTime(7000, t)
  lp.frequency.exponentialRampToValueAtTime(900, t + sweepS * 1.2)
  o.connect(lp)
}

function sweep(S: SynthCore, out: AudioNode, t: number, s: number, fromHz: number, toHz: number, q: number, peak: number) {
  const src = noiseSrc(S, t, t + s + 0.1)
  const bp = F(S, 'bandpass', fromHz, q)
  bp.frequency.setValueAtTime(fromHz, t)
  bp.frequency.exponentialRampToValueAtTime(toHz, t + s)
  const g = G(S)
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(peak, t + Math.min(0.05, s / 4))
  g.gain.setValueAtTime(peak, t + s - 0.04)
  g.gain.linearRampToValueAtTime(0, t + s + 0.04)
  src.connect(bp).connect(g).connect(out)
}

/** Filtered noise held at `peak` from `t` to `end` (rising over `rise`, then falling with time constant `fadeTau`), its filter gliding `fromHz` to `toHz`; nothing under 50 Hz. */
function pour(S: SynthCore, out: AudioNode, t: number, end: number, o: { type: BiquadFilterType; fromHz: number; toHz: number; q: number; peak: number; rise: number; fadeTau: number }) {
  const src = noiseSrc(S, t, end + o.fadeTau * 7)
  const f = F(S, o.type, o.fromHz, o.q)
  f.frequency.setValueAtTime(o.fromHz, t)
  f.frequency.exponentialRampToValueAtTime(o.toHz, end)
  const g = G(S)
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(o.peak, t + o.rise)
  g.gain.setValueAtTime(o.peak, end)
  g.gain.setTargetAtTime(0, end, o.fadeTau)
  src.connect(F(S, 'highpass', 50, 0.7)).connect(f).connect(g).connect(out)
}

const fixed = (s: number) => () => s

/** By death style (`effects/deathStyles.ts`): what the enemy is made of. */
const KILL_BODIES: Record<KillSound, { lengthS: number; render: (S: SynthCore, out: AudioNode, t: number) => void }> = {
  // Balloon: a rubbery snap, a pitched plip and a punch.
  pop: { lengthS: 0.45, render(S, out, t) {
    noise(S, out, t, { type: 'highpass', f: 5000, q: 0.5, a: 0.0005, tau: 0.012, peak: 0.7 })
    noise(S, out, t, { type: 'bandpass', f: 1600, q: 0.6, a: 0.0005, tau: 0.035, peak: 1 })
    partial(S, out, t, 1320, { type: 'triangle', a: 0.001, tau: 0.06, peak: 0.45, bend: 1.5, bendTau: 0.015 })
    partial(S, out, t, 95, { a: 0.001, tau: 0.05, peak: 0.8, bend: 2.2, bendTau: 0.01 })
  } },
  // Bird: a burst of wing flaps falling in pitch.
  flutter: { lengthS: 0.4, render(S, out, t) {
    for (let i = 0; i < 6; i++) noise(S, out, t + i * 0.026, { type: 'bandpass', f: 1250 - i * 110, q: 1.1, a: 0.002, tau: 0.012, peak: 0.85 * (1 - i * 0.12) })
    noise(S, out, t, { type: 'highpass', f: 4000, q: 0.5, a: 0.0005, tau: 0.01, peak: 0.6 })
    partial(S, out, t, 760, { type: 'triangle', a: 0.001, tau: 0.04, peak: 0.35, bend: 1.3, bendTau: 0.02 })
    partial(S, out, t, 110, { a: 0.001, tau: 0.045, peak: 0.7, bend: 2, bendTau: 0.01 })
  } },
  // Stone, snow, scale: a tight low crunch with grit.
  crunch: { lengthS: 0.4, render(S, out, t) {
    for (let i = 0; i < 4; i++) noise(S, out, t + i * 0.011, { type: 'lowpass', f: 2200 - i * 300, q: 0.7, a: 0.0005, tau: 0.02, peak: 0.9 - i * 0.15 })
    partial(S, out, t, 230, { type: 'triangle', a: 0.001, tau: 0.07, peak: 0.6, bend: 1.4, bendTau: 0.02 })
    partial(S, out, t, 72, { a: 0.002, tau: 0.08, peak: 0.9, bend: 2, bendTau: 0.015 })
  } },
  // Water: a splash wash with falling bubbles.
  splash: { lengthS: 0.55, render(S, out, t) {
    noise(S, out, t, { type: 'lowpass', f: 3200, q: 0.5, a: 0.002, tau: 0.11, peak: 0.85 })
    noise(S, out, t, { type: 'highpass', f: 5000, q: 0.5, a: 0.001, tau: 0.04, peak: 0.45 })
    for (let i = 0; i < 4; i++) partial(S, out, t + 0.02 + i * 0.045, 980 - i * 140, { a: 0.002, tau: 0.03, peak: 0.35, bend: 0.6, bendTau: 0.02 })
    partial(S, out, t, 90, { a: 0.002, tau: 0.06, peak: 0.7, bend: 2, bendTau: 0.012 })
  } },
  // Fire: a flare of hiss over a dull thump.
  hiss: { lengthS: 0.55, render(S, out, t) {
    noise(S, out, t, { type: 'highpass', f: 3800, q: 0.5, a: 0.003, tau: 0.13, peak: 0.75 })
    noise(S, out, t, { type: 'bandpass', f: 1400, q: 0.8, a: 0.001, tau: 0.04, peak: 0.7 })
    partial(S, out, t, 2600, { a: 0.001, tau: 0.02, peak: 0.25 })
    partial(S, out, t, 80, { a: 0.002, tau: 0.06, peak: 0.8, bend: 2.4, bendTau: 0.012 })
  } },
  // Climber: a dry toy pop off the wall, then a soft puff of chalk dust.
  chalk: { lengthS: 0.5, render(S, out, t) {
    noise(S, out, t, { type: 'bandpass', f: 2100, q: 0.9, a: 0.0005, tau: 0.018, peak: 0.9 })
    partial(S, out, t, 880, { type: 'triangle', a: 0.001, tau: 0.03, peak: 0.4, bend: 1.4, bendTau: 0.012 })
    partial(S, out, t, 120, { a: 0.001, tau: 0.04, peak: 0.7, bend: 2, bendTau: 0.01 })
    noise(S, out, t + 0.012, { type: 'highpass', f: 4500, q: 0.4, a: 0.02, tau: 0.12, peak: 0.5 })
    noise(S, out, t + 0.012, { type: 'bandpass', f: 900, q: 0.5, a: 0.015, tau: 0.08, peak: 0.3 })
  } },
  // Lanternfly: the stomp's crisp shell snap, a papery rustle of wings and a soft tick.
  snap: { lengthS: 0.35, render(S, out, t) {
    noise(S, out, t, { type: 'highpass', f: 3200, q: 0.7, a: 0.0003, tau: 0.008, peak: 0.9 })
    partial(S, out, t, 2200, { type: 'triangle', a: 0.0005, tau: 0.015, peak: 0.4, bend: 1.6, bendTau: 0.006 })
    for (let i = 0; i < 4; i++) noise(S, out, t + 0.015 + i * 0.022, { type: 'bandpass', f: 2600 - i * 260, q: 1.4, a: 0.002, tau: 0.01, peak: 0.5 * (1 - i * 0.18) })
    partial(S, out, t, 140, { a: 0.001, tau: 0.03, peak: 0.55, bend: 2, bendTau: 0.008 })
  } },
  // Rat: a rubber toy's two-note squeak rising, a soft pop and a puff of fur.
  squeak: { lengthS: 0.4, render(S, out, t) {
    partial(S, out, t, 1900, { type: 'triangle', a: 0.002, tau: 0.035, peak: 0.45, bend: 0.6, bendTau: 0.02 })
    partial(S, out, t + 0.06, 2500, { type: 'triangle', a: 0.002, tau: 0.045, peak: 0.4, bend: 0.65, bendTau: 0.025 })
    noise(S, out, t, { type: 'bandpass', f: 1800, q: 0.8, a: 0.0005, tau: 0.015, peak: 0.7 })
    partial(S, out, t, 130, { a: 0.001, tau: 0.04, peak: 0.6, bend: 2, bendTau: 0.01 })
    noise(S, out, t + 0.01, { type: 'highpass', f: 4000, q: 0.4, a: 0.01, tau: 0.07, peak: 0.35 })
  } },
  // Billboard bot: a tube's pop, the lit panel cracking and a tinkle of glass falling.
  shatter: { lengthS: 0.5, render(S, out, t) {
    noise(S, out, t, { type: 'highpass', f: 4200, q: 0.6, a: 0.0003, tau: 0.02, peak: 0.85 })
    partial(S, out, t, 110, { a: 0.001, tau: 0.04, peak: 0.6, bend: 2, bendTau: 0.01 })
    for (let i = 0; i < 5; i++) partial(S, out, t + 0.02 + i * 0.03, 3400 + ((i * 1370) % 2100), { a: 0.0005, tau: 0.03, peak: 0.28 * (1 - i * 0.12) })
    noise(S, out, t + 0.015, { type: 'bandpass', f: 6500, q: 1.2, a: 0.004, tau: 0.08, peak: 0.4 })
  } },
  // Storm puff: an electric crackle, a falling zap and a soft roll of toy thunder under it.
  zap: { lengthS: 0.6, render(S, out, t) {
    for (let i = 0; i < 5; i++) noise(S, out, t + i * 0.017 + (i % 2) * 0.006, { type: 'highpass', f: 3600 + i * 300, q: 0.7, a: 0.0003, tau: 0.007, peak: 0.85 * (1 - i * 0.12) })
    partial(S, out, t, 900, { type: 'square', a: 0.001, tau: 0.05, peak: 0.18, bend: 2.5, bendTau: 0.05 })
    noise(S, out, t + 0.03, { type: 'lowpass', f: 380, q: 0.6, a: 0.03, tau: 0.16, peak: 0.6 })
    partial(S, out, t, 85, { a: 0.002, tau: 0.07, peak: 0.75, bend: 2, bendTau: 0.012 })
  } },
}

function killBody(sound: KillSound): Recipe {
  const body = KILL_BODIES[sound]
  return { id: `kill.${sound}`, lengthS: fixed(body.lengthS), render: (S, out, t) => body.render(S, out, t) }
}

export const RECIPES: readonly Recipe[] = [
  // The blaster: a click, a square zap falling 1.1 kHz → 170 Hz, a sub punch and a breath of air. Dry and short.
  { id: 'fire', variants: 2, lengthS: fixed(0.16), render(S, out, t, _b, variant) {
    const k = variant ? 0.93 : 1
    noise(S, out, t, { type: 'highpass', f: 3500, q: 0.7, a: 0.0005, tau: 0.003, peak: 0.9 })
    zap(S, out, t, 'square', 1100 * k, 170 * k, 0.06, 0.02, 0.55)
    partial(S, out, t, 58 * k, { a: 0.001, tau: 0.026, peak: 0.8, bend: 3, bendTau: 0.012 })
    noise(S, out, t + 0.004, { type: 'bandpass', f: 2200, q: 1.2, a: 0.001, tau: 0.016, peak: 0.35 })
  } },
  // Pickup guns (#185). Spread: a sawtooth buzz over a wide noise burst and a deeper punch.
  { id: 'fire.spread', lengthS: fixed(0.2), render(S, out, t) {
    noise(S, out, t, { type: 'lowpass', f: 2600, q: 0.6, a: 0.0005, tau: 0.03, peak: 0.8 })
    zap(S, out, t, 'sawtooth', 760, 120, 0.09, 0.03, 0.5)
    partial(S, out, t, 48, { a: 0.001, tau: 0.035, peak: 0.9, bend: 3, bendTau: 0.014 })
  } },
  // Rapid: a tight square tick an octave up.
  { id: 'fire.rapid', lengthS: fixed(0.08), render(S, out, t) {
    noise(S, out, t, { type: 'highpass', f: 5000, q: 0.7, a: 0.0005, tau: 0.002, peak: 0.7 })
    zap(S, out, t, 'square', 1900, 800, 0.03, 0.01, 0.5)
  } },
  // Piercing: a long falling triangle laser with a glassy top.
  { id: 'fire.piercing', lengthS: fixed(0.26), render(S, out, t) {
    zap(S, out, t, 'triangle', 2600, 380, 0.16, 0.05, 0.7)
    partial(S, out, t, 5200, { a: 0.0005, tau: 0.03, peak: 0.25, bend: 0.5, bendTau: 0.05 })
    partial(S, out, t, 70, { a: 0.001, tau: 0.03, peak: 0.6, bend: 2.5, bendTau: 0.012 })
  } },
  // Pickup shot: a glock run up the key and a bell on the octave.
  { id: 'pickup', lengthS: fixed(1.2), render(S, out, t, b) {
    run(S, out, 'glock', t, 0.05, 0.08, b, [0, 2, 4, 7], 1, 1)
    playInstrument(S, out, 'bell', t + 0.2, 0.3, keyNote(b.key, 7, 1), 0.8)
  } },
  // Hit: a bright metallic tink.
  { id: 'hit', lengthS: fixed(0.08), render(S, out, t) {
    partial(S, out, t, 2900, { a: 0.0005, tau: 0.014, peak: 0.6 })
    partial(S, out, t, 4350, { a: 0.0005, tau: 0.008, peak: 0.35 })
    partial(S, out, t, 1450, { type: 'triangle', a: 0.0005, tau: 0.01, peak: 0.3 })
    noise(S, out, t, { type: 'bandpass', f: 6000, q: 1.5, a: 0.0005, tau: 0.004, peak: 0.5 })
  } },
  killBody('pop'),
  killBody('flutter'),
  killBody('crunch'),
  killBody('splash'),
  killBody('hiss'),
  killBody('chalk'),
  killBody('squeak'),
  killBody('snap'),
  killBody('shatter'),
  killBody('zap'),
  // 2×: a kick under the body.
  { id: 'kill.thump', lengthS: fixed(0.4), render(S, out, t) {
    hitDrum(S, out, 'kick', t, 1)
    hitDrum(S, out, 'tomlo', t, 0.5)
  } },
  // 3×: a coin ding in key (fifth, then octave).
  { id: 'kill.ring', lengthS: fixed(0.8), render(S, out, t, b) {
    playInstrument(S, out, 'glock', t, 0.1, keyNote(b.key, 4, 2), 0.9)
    playInstrument(S, out, 'glock', t + 0.055, 0.2, keyNote(b.key, 7, 2), 1)
  } },
  // 5×: a pinball payout run up the key (the FRENZY sting has the crash; one per kill would wash out the chain).
  { id: 'kill.payout', lengthS: fixed(0.7), render(S, out, t, b) {
    run(S, out, 'glock', t, 0.032, 0.06, b, [0, 2, 4, 7, 9], 1, 0.9)
  } },
  // Chain lost: a chromatic power-down from the fifth, then a falling triangle.
  { id: 'comboBreak', lengthS: fixed(0.6), render(S, out, t, b) {
    const top = keyNote(b.key, 4, 0)
    for (let i = 0; i < 3; i++) playInstrument(S, out, 'chip', t + i * 0.075, 0.06, top - i, 0.8 - i * 0.1)
    zap(S, out, t + 0.225, 'triangle', 330, 90, 0.25, 0.07, 0.5)
  } },
  // A bystander shot (#518): a game-show "wrong" buzzer, two flat square-wave honks a semitone apart, falling.
  { id: 'penalty', lengthS: fixed(0.55), render(S, out, t) {
    zap(S, out, t, 'square', 185, 175, 0.16, 0.09, 0.7)
    zap(S, out, t, 'sawtooth', 92, 88, 0.16, 0.09, 0.4)
    zap(S, out, t + 0.2, 'square', 175, 150, 0.26, 0.13, 0.75)
    zap(S, out, t + 0.2, 'sawtooth', 87, 75, 0.26, 0.13, 0.45)
  } },
  // FRENZY: two brass stabs on the beat (tonic, then the octave), crash, kick and timpani, a glock run between.
  { id: 'frenzy', lengthS: (b) => b.beatS * 2 + 1.2, render(S, out, t, b) {
    hitDrum(S, out, 'crash', t, 1)
    hitDrum(S, out, 'kick', t, 1)
    playInstrument(S, out, 'timpani', t, 0.4, keyNote(b.key, 0, -2), 1)
    chord(S, out, 'brass', t, b.beatS * 0.45, b, [0, 2, 4, 7], 0, 1.3)
    run(S, out, 'glock', t + b.beatS * 0.25, b.beatS / 8, 0.06, b, [0, 2, 4, 7], 1, 0.7)
    chord(S, out, 'brass', t + b.beatS, b.beatS * 0.9, b, [0, 2, 4, 7], 1, 1.3)
    hitDrum(S, out, 'kick', t + b.beatS, 0.9)
    hitDrum(S, out, 'crash', t + b.beatS, 0.6)
  } },
  // FRENZY lift: one bar on the score's grid, looped while the 5× tier holds: sixteenth hats and an arpeggio.
  { id: 'frenzyLift', lengthS: (b) => b.beatS * b.beats + 0.6, loopS: (b) => b.beatS * b.beats, render(S, out, t, b) {
    const step = b.beatS / 4
    const arp = [0, 2, 4, 7, 9, 7, 4, 2]
    for (let i = 0; i < b.beats * 4; i++) {
      hitDrum(S, out, 'hat', t + i * step, i % 2 ? 0.45 : 0.85)
      if (i % 2 === 0) playInstrument(S, out, 'chip', t + i * step, step * 0.9, keyNote(b.key, arp[(i / 2) % arp.length], 1), 0.55)
    }
  } },
  // Wave incoming: V (major, so harmonic minor too) then I on brass, a tom under each, on the beat.
  { id: 'waveTell', lengthS: (b) => b.beatS * 2 + 0.9, render(S, out, t, b) {
    for (const n of [7, 11, 14]) playInstrument(S, out, 'brass', t, b.beatS * 0.4, b.key.tonic - 12 + n, 1.2 / Math.sqrt(3))
    hitDrum(S, out, 'tommid', t, 0.9)
    chord(S, out, 'brass', t + b.beatS, b.beatS * 0.9, b, [0, 2, 4, 7], 0, 1.3)
    hitDrum(S, out, 'tomlo', t + b.beatS, 1)
    hitDrum(S, out, 'crash', t + b.beatS, 0.45)
  } },
  // The Golden Blimp's balloon: the pop, then coins up the key and a bell on the octave.
  { id: 'goldenBalloon', lengthS: fixed(1.4), when: (b) => b.boss, render(S, out, t, b) {
    KILL_BODIES.pop.render(S, out, t)
    run(S, out, 'glock', t + 0.04, 0.045, 0.08, b, [0, 2, 4, 7, 9], 1, 1)
    playInstrument(S, out, 'bell', t + 0.27, 0.3, keyNote(b.key, 7, 1), 0.8)
  } },
  // Boss arrives: minor i → bVI → V on low brass and timpani, a gong under the last.
  { id: 'bossArrival', lengthS: fixed(3.2), when: (b) => b.boss, render(S, out, t, b) {
    const root = b.key.tonic - 12
    const chords = [[0, 3, 7], [-4, 0, 3], [-5, -1, 2]]
    chords.forEach((c, i) => {
      const at = t + i * 0.32
      const last = i === chords.length - 1
      for (const n of c) playInstrument(S, out, 'brass', at, last ? 0.9 : 0.26, root + n, 0.75)
      playInstrument(S, out, 'timpani', at, 0.3, root - 12 + c[0], 1)
    })
    hitDrum(S, out, 'gong', t + 0.64, 0.9)
  } },
  // Boss hit: a low tom and a metal clank.
  { id: 'bossHit', lengthS: fixed(0.4), when: (b) => b.boss, render(S, out, t) {
    hitDrum(S, out, 'tomlo', t, 1)
    partial(S, out, t, 520, { type: 'square', a: 0.001, tau: 0.03, peak: 0.25 })
    partial(S, out, t, 1230, { a: 0.001, tau: 0.02, peak: 0.25 })
    noise(S, out, t, { type: 'bandpass', f: 2600, q: 2, a: 0.0005, tau: 0.01, peak: 0.4 })
  } },
  // Boss down: a low boom, crash and gong, then a major chord on brass with a glock run.
  { id: 'bossDefeat', lengthS: fixed(3.2), when: (b) => b.boss, render(S, out, t, b) {
    hitDrum(S, out, 'kick', t, 1)
    hitDrum(S, out, 'crash', t, 1)
    hitDrum(S, out, 'gong', t, 0.7)
    noise(S, out, t, { type: 'lowpass', f: 700, q: 0.5, a: 0.005, tau: 0.25, peak: 1 })
    const major = { tonic: b.key.tonic, minor: false }
    const at = t + 0.18
    for (const n of [0, 4, 7, 12]) playInstrument(S, out, 'brass', at, 1, major.tonic + n, 0.6)
    run(S, out, 'glock', at, 0.05, 0.1, { ...b, key: major }, [0, 2, 4, 7, 9, 11, 14], 1, 0.7)
  } },
  // Firework rocket: a whistle rising through a narrow band; baked at three lengths.
  { id: 'fireworkWhistle', variants: WHISTLE_LENGTHS_S.length, lengthS: (_b, v) => WHISTLE_LENGTHS_S[v] + 0.15, when: (b) => b.fireworks,
    render(S, out, t, _b, v) {
      const { startHz, endHz, q } = FIREWORK_SFX.whistle
      sweep(S, out, t, WHISTLE_LENGTHS_S[v], startHz, endHz, q, 1)
    } },
  // Firework burst: a crackling crack over a kick.
  { id: 'fireworkPop', lengthS: fixed(1), when: (b) => b.fireworks, render(S, out, t) {
    noise(S, out, t, { type: 'lowpass', f: 3200, q: 0.5, a: 0.001, tau: 0.08, peak: 1 })
    for (let i = 0; i < 7; i++) noise(S, out, t + 0.06 + i * 0.05 + (i % 3) * 0.013, { type: 'highpass', f: 5000, q: 0.5, a: 0.0005, tau: 0.01, peak: 0.5 - i * 0.05 })
    hitDrum(S, out, 'kick', t, 0.7)
  } },
  // The on-ride photo's camera (#701): the shutter's click-clack, then the flash's capacitor whine falling away.
  { id: 'shutter', lengthS: fixed(0.45), render(S, out, t) {
    noise(S, out, t, { type: 'bandpass', f: 3800, q: 1.4, a: 0.0005, tau: 0.008, peak: 1 })
    noise(S, out, t + 0.07, { type: 'bandpass', f: 2200, q: 1.2, a: 0.0005, tau: 0.012, peak: 0.85 })
    sweep(S, out, t + 0.02, 0.35, 7000, 4500, 6, 0.12)
  } },
  // Results stars: bell + glock on the third, fifth and octave.
  ...[2, 4, 7].map((deg, i): Recipe => ({ id: `star${i + 1}` as ArcadeSoundId, lengthS: fixed(1.6), render(S, out, t, b) {
    playInstrument(S, out, 'bell', t, 0.4, keyNote(b.key, deg, 1), 0.9)
    playInstrument(S, out, 'glock', t, 0.2, keyNote(b.key, deg, 2), 0.6)
  } })),
  // Menus: a chip blip, a two-note back, a rising launch over a whoosh, and the title's PLAY whoosh alone.
  { id: 'uiSelect', lengthS: fixed(0.12), render(S, out, t, b) {
    playInstrument(S, out, 'chip', t, 0.03, keyNote(b.key, 4, 1), 0.9)
  } },
  { id: 'uiBack', lengthS: fixed(0.22), render(S, out, t, b) {
    playInstrument(S, out, 'chip', t, 0.04, keyNote(b.key, 4, 1), 0.85)
    playInstrument(S, out, 'chip', t + 0.06, 0.06, keyNote(b.key, 0, 1), 0.85)
  } },
  { id: 'uiLaunch', lengthS: fixed(0.7), render(S, out, t, b) {
    run(S, out, 'chip', t, 0.045, 0.04, b, [0, 2, 4, 7], 1, 0.9)
    sweep(S, out, t, 0.35, 400, 4000, 1.2, 0.5)
  } },
  { id: 'uiWhoosh', lengthS: fixed(0.6), render(S, out, t) {
    sweep(S, out, t, 0.4, 300, 3200, 1.2, 1)
  } },
  // The ride (#697): leaving the station, a magnetic whine climbing over a whoosh and a kick; the lift's chain, a dog's clank.
  { id: 'rideLaunch', lengthS: fixed(1.6), render(S, out, t) {
    sweep(S, out, t, 0.9, 150, 2800, 0.9, 1)
    zap(S, out, t, 'sawtooth', 70, 420, 0.9, 0.45, 0.35)
    hitDrum(S, out, 'kick', t, 0.8)
  } },
  { id: 'rideChain', variants: 2, lengthS: fixed(0.12), render(S, out, t, _b, v) {
    const f = v ? 1.06 : 1
    partial(S, out, t, 1250 * f, { a: 0.0005, tau: 0.02, peak: 0.5 })
    partial(S, out, t, 1980 * f, { a: 0.0005, tau: 0.012, peak: 0.35 })
    partial(S, out, t, 3150 * f, { a: 0.0005, tau: 0.007, peak: 0.25 })
    partial(S, out, t, 180, { type: 'triangle', a: 0.001, tau: 0.03, peak: 0.6 })
    noise(S, out, t, { type: 'bandpass', f: 2500, q: 1.2, a: 0.0005, tau: 0.008, peak: 0.6 })
  } },
  // A junction's switch (#702): the points thrown, a low iron clunk and the latch's clack after it.
  { id: 'trackSwitch', lengthS: fixed(0.5), render(S, out, t) {
    hitDrum(S, out, 'kick', t, 0.7)
    partial(S, out, t, 95, { type: 'triangle', a: 0.002, tau: 0.09, peak: 0.7 })
    partial(S, out, t, 610, { a: 0.001, tau: 0.035, peak: 0.35 })
    noise(S, out, t, { type: 'bandpass', f: 900, q: 1.5, a: 0.001, tau: 0.03, peak: 0.5 })
    partial(S, out, t + 0.09, 1450, { a: 0.0005, tau: 0.015, peak: 0.35 })
    noise(S, out, t + 0.09, { type: 'bandpass', f: 3000, q: 1.2, a: 0.0005, tau: 0.01, peak: 0.45 })
  } },
  // The dune slip (#1554, level 2's `DUNE_SLIP`): the cornice cracks, then a low pouring rumble with a grain hiss over it runs
  // the slide's length (`breakS` + `runS`), sinking in pitch and thinning out as the fan settles. Only a level with a slip.
  { id: 'duneSlip', lengthS: fixed(3.6), when: (b) => b.duneSlip, render(S, out, t) {
    noise(S, out, t, { type: 'bandpass', f: 1900, q: 0.9, a: 0.0005, tau: 0.025, peak: 0.9 })
    noise(S, out, t + 0.045, { type: 'bandpass', f: 3200, q: 1.4, a: 0.0005, tau: 0.012, peak: 0.5 })
    partial(S, out, t, 130, { type: 'triangle', a: 0.002, tau: 0.12, peak: 0.75, bend: 1.7, bendTau: 0.04 })
    hitDrum(S, out, 'kick', t + 0.02, 0.45)
    const from = t + 0.2
    const end = t + DUNE_SLIP_SOUND.breakS + DUNE_SLIP_SOUND.runS
    pour(S, out, from, end, { type: 'lowpass', fromHz: 280, toHz: 120, q: 0.8, peak: 0.8, rise: 0.45, fadeTau: 0.3 })
    pour(S, out, from, end, { type: 'bandpass', fromHz: 900, toHz: 420, q: 0.6, peak: 0.75, rise: 0.3, fadeTau: 0.22 })
    pour(S, out, from + 0.1, end, { type: 'bandpass', fromHz: 3200, toHz: 1700, q: 0.8, peak: 0.3, rise: 0.25, fadeTau: 0.18 })
    // The grains: a trickle of ticks, thick at the break and thinning as the slide slows.
    const rng = createRng(1554)
    for (let i = 0; i < 48; i++) {
      const u = (i + rng()) / 48
      noise(S, out, from + (end + 0.3 - from) * u ** 1.6, { type: 'bandpass', f: 4200 + 1800 * rng(), q: 2.2, a: 0.0005, tau: 0.004, peak: 0.28 * (1 - 0.7 * u) })
    }
  } },
  // Ring the Bell (#1368): the striker's mallet on its pad, a hollow wooden thunk (pitched up the scale as it plays).
  { id: 'strikerThunk', lengthS: fixed(0.3), when: (b) => b.fireworks, render(S, out, t) {
    partial(S, out, t, 150, { type: 'triangle', a: 0.001, tau: 0.06, peak: 0.8 })
    partial(S, out, t, 420, { a: 0.001, tau: 0.03, peak: 0.35 })
    noise(S, out, t, { type: 'bandpass', f: 700, q: 1.4, a: 0.0005, tau: 0.02, peak: 0.6 })
  } },
  // The puck rings the bell: a bright clang on the bell and glock over a crash, the fair's prize sound.
  { id: 'bellClang', lengthS: fixed(2.4), when: (b) => b.fireworks, render(S, out, t, b) {
    hitDrum(S, out, 'crash', t, 0.5)
    partial(S, out, t, 1180, { a: 0.0005, tau: 0.7, peak: 0.6 })
    partial(S, out, t, 2950, { a: 0.0005, tau: 0.35, peak: 0.3 })
    playInstrument(S, out, 'bell', t, 0.6, keyNote(b.key, 0, 2), 1)
    playInstrument(S, out, 'glock', t + 0.08, 0.3, keyNote(b.key, 4, 2), 0.6)
  } },
  // The Barker's Call (#1367): the showman's hand bell, rung twice, the octave then the fifth over it. Only a level the barker calls.
  { id: 'barkerBell', lengthS: fixed(1.1), when: (b) => b.barker, render(S, out, t, b) {
    playInstrument(S, out, 'bell', t, 0.25, keyNote(b.key, 0, 2), 0.9)
    playInstrument(S, out, 'bell', t + 0.14, 0.35, keyNote(b.key, 4, 2), 0.8)
  } },
  // Charge the Jelly (#1374): a jellyfish charged, a glassy rising chime, the fifth then the octave over the tonic.
  { id: 'jellyCharge', variants: 2, lengthS: fixed(0.45), when: (b) => b.biome === 'ocean', render(S, out, t, b, v) {
    playInstrument(S, out, 'glock', t, 0.12, keyNote(b.key, v ? 7 : 4, 2), 0.7)
    playInstrument(S, out, 'glock', t + 0.05, 0.18, keyNote(b.key, v ? 9 : 7, 2), 0.55)
  } },
  // Its pop at full charge: the chime's run to the top, over a soft electric fizz.
  { id: 'jellyPop', lengthS: fixed(0.8), when: (b) => b.biome === 'ocean', render(S, out, t, b) {
    run(S, out, 'glock', t, 0.04, 0.1, b, [7, 9, 11, 14], 2, 0.7)
    playInstrument(S, out, 'bell', t + 0.14, 0.3, keyNote(b.key, 14, 2), 0.6)
    noise(S, out, t, { type: 'bandpass', f: 5000, q: 0.8, a: 0.001, tau: 0.12, peak: 0.35 })
  } },
  // Countdown: Ready / Set on the tonic, GO an octave up with the fifth and a crash.
  { id: 'countReady', lengthS: fixed(0.35), render(S, out, t, b) {
    playInstrument(S, out, 'chip', t, 0.12, keyNote(b.key, 0, 1), 1)
  } },
  { id: 'countGo', lengthS: fixed(0.9), render(S, out, t, b) {
    chord(S, out, 'chip', t, 0.35, b, [0, 4, 7], 1, 1.4)
    hitDrum(S, out, 'crash', t, 0.4)
  } },
]
