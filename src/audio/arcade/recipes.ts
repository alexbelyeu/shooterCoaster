/** The arcade SFX drawn with the score engine's own instruments; musical ones in scale degrees of the level score's key. */
import type { BiomeType } from '@/types/level'
import {
  keyNote, WHISTLE_LENGTHS_S, FIREWORK_SFX, DUNE_SLIP_SOUND, type ArcadeSoundId, type KillSound, type MusicKey,
} from '../sfxDesign'
import { SFX_COLOUR, type GunVoice, type HitVoice, type KillAccent } from '../sfxColour'
import { createRng } from '@/utils/rng'
import { hitDrum, playInstrument, toolbox, type SynthCore } from '../scrim/synth'
import { AMBIENCE_RECIPES, type WorldAmbience } from './ambience'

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
  /** A level's world's ambience bed and details (#1446, `World.ambience`); null in the menus. */
  ambience: WorldAmbience | null
  /** The level's ice shelf breaks (`LevelConfig.environment.shelfBreak`, #1384). */
  shelfBreak: boolean
  /** The level's lava overflows (`LevelConfig.mechanics.overflow`, #1386). */
  overflow: boolean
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
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)
type Strike = (S: SynthCore, out: AudioNode, t: number) => void

/** Each world's gun (#1445): a transient (`click`, which the pickup guns take too), then a body and a short tail. All gone in 150 ms; guns stay dry. */
const GUN_VOICES: Record<GunVoice, { click: Strike; body: (S: SynthCore, out: AudioNode, t: number, k: number) => void }> = {
  // The blaster: a click, a square zap falling 1.1 kHz → 170 Hz, a sub punch and a breath of air.
  blaster: {
    click: (S, out, t) => noise(S, out, t, { type: 'highpass', f: 3500, q: 0.7, a: 0.0005, tau: 0.003, peak: 0.9 }),
    body(S, out, t, k) {
      zap(S, out, t, 'square', 1100 * k, 170 * k, 0.06, 0.02, 0.55)
      partial(S, out, t, 58 * k, { a: 0.001, tau: 0.026, peak: 0.8, bend: 3, bendTau: 0.012 })
      noise(S, out, t + 0.004, { type: 'bandpass', f: 2200, q: 1.2, a: 0.001, tau: 0.016, peak: 0.35 })
    },
  },
  // A six-gun: a hard crack, a wooden bark, a thin ricochet whine falling off it.
  sixgun: {
    click: (S, out, t) => noise(S, out, t, { type: 'highpass', f: 2400, q: 0.9, a: 0.0003, tau: 0.004, peak: 1 }),
    body(S, out, t, k) {
      noise(S, out, t + 0.002, { type: 'bandpass', f: 950 * k, q: 2.2, a: 0.0008, tau: 0.012, peak: 0.85 })
      partial(S, out, t, 72 * k, { a: 0.001, tau: 0.02, peak: 0.75, bend: 2.6, bendTau: 0.01 })
      partial(S, out, t + 0.012, 2300 * k, { type: 'triangle', a: 0.002, tau: 0.018, peak: 0.22, bend: 1.45, bendTau: 0.03 })
    },
  },
  // A wet bloop: a rising sine bubble over a soft square drop.
  bubble: {
    click: (S, out, t) => noise(S, out, t, { type: 'highpass', f: 4200, q: 0.6, a: 0.0005, tau: 0.002, peak: 0.7 }),
    body(S, out, t, k) {
      partial(S, out, t, 420 * k, { a: 0.001, tau: 0.02, peak: 0.85, bend: 0.4, bendTau: 0.012 })
      zap(S, out, t, 'square', 760 * k, 210 * k, 0.05, 0.016, 0.3)
      partial(S, out, t, 62 * k, { a: 0.001, tau: 0.022, peak: 0.7, bend: 2.4, bendTau: 0.01 })
      noise(S, out, t + 0.006, { type: 'bandpass', f: 1300, q: 1.6, a: 0.002, tau: 0.012, peak: 0.25 })
    },
  },
  // Glassy and light: a very high snap, a bright triangle zap, inharmonic glass partials and only a breath of low end.
  icicle: {
    click: (S, out, t) => noise(S, out, t, { type: 'highpass', f: 6500, q: 0.8, a: 0.0003, tau: 0.003, peak: 1 }),
    body(S, out, t, k) {
      zap(S, out, t, 'triangle', 3400 * k, 950 * k, 0.05, 0.016, 0.6)
      partial(S, out, t, 5300 * k, { a: 0.0005, tau: 0.014, peak: 0.3 })
      partial(S, out, t, 7450 * k, { a: 0.0005, tau: 0.009, peak: 0.2 })
      partial(S, out, t, 110 * k, { a: 0.001, tau: 0.014, peak: 0.4, bend: 2, bendTau: 0.008 })
    },
  },
  // Heavy and gritty: a grinding transient, a low sawtooth fall, a deep sub and a hammer's metal ring.
  forge: {
    click: (S, out, t) => noise(S, out, t, { type: 'bandpass', f: 1800, q: 0.7, a: 0.0005, tau: 0.005, peak: 1 }),
    body(S, out, t, k) {
      zap(S, out, t, 'sawtooth', 620 * k, 95 * k, 0.07, 0.02, 0.7)
      partial(S, out, t, 46 * k, { a: 0.001, tau: 0.024, peak: 0.95, bend: 3, bendTau: 0.012 })
      partial(S, out, t, 1260 * k, { a: 0.0005, tau: 0.012, peak: 0.22 })
      partial(S, out, t, 1830 * k, { a: 0.0005, tau: 0.009, peak: 0.16 })
    },
  },
  // A rubber band's thwip: a clap's three slaps, a fast-falling sine snap and a snare's crack.
  rubber: {
    click(S, out, t) {
      for (let i = 0; i < 3; i++) noise(S, out, t + i * 0.006, { type: 'bandpass', f: 1250, q: 1.1, a: 0.0005, tau: 0.003, peak: 0.85 - i * 0.15 })
    },
    body(S, out, t, k) {
      partial(S, out, t, 210 * k, { a: 0.001, tau: 0.02, peak: 0.85, bend: 3.2, bendTau: 0.008 })
      noise(S, out, t + 0.002, { type: 'highpass', f: 2200, q: 0.6, a: 0.001, tau: 0.012, peak: 0.45 })
      partial(S, out, t, 330 * k, { type: 'triangle', a: 0.001, tau: 0.012, peak: 0.3 })
    },
  },
  // Crushed and filtered: a band-limited tick, a muffled square zap and a narrow telephone-band crackle.
  lofi: {
    click: (S, out, t) => noise(S, out, t, { type: 'bandpass', f: 2800, q: 2.4, a: 0.0005, tau: 0.003, peak: 1 }),
    body(S, out, t, k) {
      zap(S, out, t, 'square', 820 * k, 150 * k, 0.06, 0.018, 0.45)
      noise(S, out, t + 0.003, { type: 'bandpass', f: 1500, q: 3, a: 0.001, tau: 0.014, peak: 0.45 })
      partial(S, out, t, 55 * k, { a: 0.001, tau: 0.022, peak: 0.75, bend: 2.5, bendTau: 0.012 })
    },
  },
  // A blowpipe: a breathy puff, a hollow wooden knock and a soft thud.
  blowpipe: {
    click: (S, out, t) => noise(S, out, t, { type: 'bandpass', f: 1700, q: 0.7, a: 0.003, tau: 0.008, peak: 0.9 }),
    body(S, out, t, k) {
      partial(S, out, t + 0.002, 540 * k, { type: 'triangle', a: 0.001, tau: 0.016, peak: 0.75 })
      partial(S, out, t + 0.002, 1490 * k, { a: 0.0005, tau: 0.008, peak: 0.3 })
      partial(S, out, t, 85 * k, { a: 0.001, tau: 0.02, peak: 0.6, bend: 1.8, bendTau: 0.01 })
    },
  },
  // A flintlock: the flint's snap, a powder whoomph and a low boom.
  flintlock: {
    click: (S, out, t) => noise(S, out, t, { type: 'highpass', f: 5200, q: 0.7, a: 0.0003, tau: 0.002, peak: 0.9 }),
    body(S, out, t, k) {
      noise(S, out, t + 0.004, { type: 'lowpass', f: 1300 * k, q: 0.6, a: 0.002, tau: 0.018, peak: 0.95 })
      partial(S, out, t + 0.004, 50 * k, { a: 0.002, tau: 0.022, peak: 0.85, bend: 2.6, bendTau: 0.012 })
      noise(S, out, t + 0.004, { type: 'bandpass', f: 3000, q: 1, a: 0.001, tau: 0.01, peak: 0.35 })
    },
  },
  // A pickaxe on ore: a hard metallic clink, a puff of rock dust and a dull thud.
  pickaxe: {
    click(S, out, t) {
      partial(S, out, t, 3150, { a: 0.0003, tau: 0.012, peak: 0.6 })
      partial(S, out, t, 4870, { a: 0.0003, tau: 0.007, peak: 0.4 })
    },
    body(S, out, t, k) {
      noise(S, out, t + 0.002, { type: 'lowpass', f: 900 * k, q: 0.7, a: 0.001, tau: 0.016, peak: 0.8 })
      partial(S, out, t, 66 * k, { a: 0.001, tau: 0.02, peak: 0.75, bend: 2, bendTau: 0.012 })
      noise(S, out, t + 0.01, { type: 'bandpass', f: 2600, q: 1.5, a: 0.002, tau: 0.01, peak: 0.25 })
    },
  },
}

const gunClick = (b: BakeSpec) => GUN_VOICES[SFX_COLOUR[b.biome].gun].click

/** Each world's hit tick (#1445): short, high and dry, under the kills. */
const HIT_VOICES: Record<HitVoice, Strike> = {
  // A bright metallic tink.
  tink(S, out, t) {
    partial(S, out, t, 2900, { a: 0.0005, tau: 0.014, peak: 0.6 })
    partial(S, out, t, 4350, { a: 0.0005, tau: 0.008, peak: 0.35 })
    partial(S, out, t, 1450, { type: 'triangle', a: 0.0005, tau: 0.01, peak: 0.3 })
    noise(S, out, t, { type: 'bandpass', f: 6000, q: 1.5, a: 0.0005, tau: 0.004, peak: 0.5 })
  },
  // A ricochet's falling ping.
  ricochet(S, out, t) {
    noise(S, out, t, { type: 'highpass', f: 4500, q: 0.7, a: 0.0003, tau: 0.003, peak: 0.6 })
    partial(S, out, t, 2500, { type: 'triangle', a: 0.001, tau: 0.018, peak: 0.6, bend: 1.6, bendTau: 0.02 })
  },
  // A drop into water: a sine rising fast.
  plip(S, out, t) {
    partial(S, out, t, 1900, { a: 0.0008, tau: 0.016, peak: 0.7, bend: 0.45, bendTau: 0.008 })
    noise(S, out, t, { type: 'highpass', f: 6000, q: 0.5, a: 0.0005, tau: 0.003, peak: 0.3 })
  },
  // Struck glass: high inharmonic partials.
  glass(S, out, t) {
    partial(S, out, t, 4100, { a: 0.0004, tau: 0.02, peak: 0.55 })
    partial(S, out, t, 6150, { a: 0.0004, tau: 0.012, peak: 0.35 })
    partial(S, out, t, 8900, { a: 0.0004, tau: 0.008, peak: 0.25 })
  },
  // Iron on iron, lower and denser than the tink.
  clank(S, out, t) {
    partial(S, out, t, 1240, { type: 'triangle', a: 0.0005, tau: 0.014, peak: 0.55 })
    partial(S, out, t, 1770, { a: 0.0005, tau: 0.011, peak: 0.4 })
    partial(S, out, t, 2950, { a: 0.0005, tau: 0.008, peak: 0.3 })
    noise(S, out, t, { type: 'bandpass', f: 3000, q: 1.2, a: 0.0005, tau: 0.005, peak: 0.5 })
  },
  // A rubber smack: a slap of noise and a short square bump.
  smack(S, out, t) {
    noise(S, out, t, { type: 'bandpass', f: 1500, q: 1.4, a: 0.0005, tau: 0.007, peak: 0.9 })
    partial(S, out, t, 620, { type: 'square', a: 0.0005, tau: 0.01, peak: 0.25, bend: 1.7, bendTau: 0.006 })
  },
  // A filtered rim tick.
  rimtick(S, out, t) {
    partial(S, out, t, 1700, { type: 'triangle', a: 0.0005, tau: 0.008, peak: 0.6 })
    noise(S, out, t, { type: 'bandpass', f: 2400, q: 4, a: 0.0005, tau: 0.007, peak: 0.8 })
  },
  // A wood block, high.
  woodblock(S, out, t) {
    partial(S, out, t, 1180, { a: 0.0005, tau: 0.014, peak: 0.7 })
    partial(S, out, t, 3200, { a: 0.0005, tau: 0.006, peak: 0.25 })
    noise(S, out, t, { type: 'bandpass', f: 1200, q: 5, a: 0.0005, tau: 0.008, peak: 0.3 })
  },
  // A taut stay plucked by the round: a short twang and a timber knock.
  rope(S, out, t) {
    partial(S, out, t, 690, { type: 'sawtooth', a: 0.0005, tau: 0.014, peak: 0.3, bend: 1.08, bendTau: 0.01 })
    partial(S, out, t, 1660, { a: 0.0005, tau: 0.01, peak: 0.4 })
    noise(S, out, t, { type: 'bandpass', f: 2600, q: 1.5, a: 0.0005, tau: 0.005, peak: 0.55 })
  },
  // A chip off rock: a dull tick and grit.
  stone(S, out, t) {
    noise(S, out, t, { type: 'lowpass', f: 2600, q: 0.8, a: 0.0005, tau: 0.007, peak: 0.9 })
    partial(S, out, t, 940, { a: 0.0005, tau: 0.009, peak: 0.45 })
    partial(S, out, t, 2750, { a: 0.0005, tau: 0.005, peak: 0.3 })
  },
}

/** How loud a world's accent sits against a kill family's body. */
const ACCENT_GAIN = 0.7
const ICE_CRACKS_S = [0, 0.009, 0.021, 0.028, 0.047] as const
const BONE_RATTLE_S = [0, 0.018, 0.041, 0.06, 0.083] as const
/** A worn record's crackle after the rimshot: [delay s, high-pass Hz], uneven. */
const CRACKLE = [[0.034, 4100], [0.061, 5600], [0.097, 3300], [0.13, 4900], [0.171, 3800], [0.214, 5900]] as const

/** Each world's colour on a kill (#1445), over the family's body; it rings out in ~0.3 s, inside every family's length. */
const KILL_ACCENTS: Record<KillAccent, (S: SynthCore, out: AudioNode, t: number, b: BakeSpec) => void> = {
  // The prize counter's ding: a bell on the fifth.
  prize(S, out, t, b) {
    playInstrument(S, out, 'bell', t + 0.02, 0.15, keyNote(b.key, 4, 1), 0.6)
    partial(S, out, t + 0.02, hz(keyNote(b.key, 4, 3)), { a: 0.0005, tau: 0.03, peak: 0.2 })
  },
  // A wood crack, a twang pluck on the tonic and a ricochet ping off a rock.
  twang(S, out, t, b) {
    hitDrum(S, out, 'block', t, 1)
    playInstrument(S, out, 'guitar', t + 0.015, 0.2, keyNote(b.key, 0, 0), 0.6)
    partial(S, out, t + 0.03, 3300, { type: 'triangle', a: 0.001, tau: 0.04, peak: 0.4, bend: 1.5, bendTau: 0.05 })
  },
  // A rim click thrown into the echo on the sixteenth, twice, each throw darker.
  dubThrow(S, out, t, b) {
    for (let i = 0; i < 3; i++) {
      const lp = F(S, 'lowpass', 5000 / (i + 1), 0.7)
      lp.connect(out)
      hitDrum(S, lp, 'rim', t + (i * b.beatS) / 4, 0.9 * Math.pow(0.5, i))
    }
  },
  // Ice cracking (uneven crackles) and a celesta note on the third.
  iceCrack(S, out, t, b) {
    ICE_CRACKS_S.forEach((dt, i) => noise(S, out, t + dt, { type: 'highpass', f: 2600 + i * 500, q: 0.9, a: 0.0002, tau: 0.004, peak: 0.9 - i * 0.12 }))
    playInstrument(S, out, 'celesta', t + 0.03, 0.15, keyNote(b.key, 2, 2), 0.6)
  },
  // An anvil's clang and a burst of steam.
  anvil(S, out, t) {
    partial(S, out, t, 940, { a: 0.0005, tau: 0.09, peak: 0.45 })
    partial(S, out, t, 2590, { a: 0.0005, tau: 0.05, peak: 0.3 })
    partial(S, out, t, 4120, { a: 0.0005, tau: 0.03, peak: 0.2 })
    noise(S, out, t + 0.03, { type: 'highpass', f: 4800, q: 0.5, a: 0.025, tau: 0.07, peak: 0.5 })
  },
  // A rep counted: a gated-snare thwack and a cowbell ping.
  rep(S, out, t) {
    hitDrum(S, out, 'gatesnare', t, 0.8)
    hitDrum(S, out, 'cowbell', t + 0.04, 0.8)
  },
  // A filtered rimshot snap and a vinyl-crackle glitch.
  vinyl(S, out, t) {
    const bp = F(S, 'bandpass', 2000, 1.2)
    bp.connect(out)
    hitDrum(S, bp, 'rim', t, 1)
    CRACKLE.forEach(([dt, f]) => noise(S, out, t + dt, { type: 'highpass', f, q: 0.7, a: 0.0002, tau: 0.0012, peak: 0.6 }))
    hitDrum(S, out, 'glitch', t + 0.05, 0.4)
  },
  // A slit log drum on the tonic, a block answering on the fifth.
  logDrum(S, out, t, b) {
    const f = hz(keyNote(b.key, 0, -1))
    partial(S, out, t, f, { a: 0.001, tau: 0.08, peak: 0.7, bend: 1.15, bendTau: 0.01 })
    partial(S, out, t, f * 2.94, { a: 0.001, tau: 0.025, peak: 0.25 })
    partial(S, out, t + 0.07, hz(keyNote(b.key, 4, 1)), { a: 0.001, tau: 0.03, peak: 0.4 })
  },
  // A ship's bell on the tonic and a sail snapping in the wind.
  shipBell(S, out, t, b) {
    playInstrument(S, out, 'bell', t + 0.02, 0.2, keyNote(b.key, 0, 1), 0.6)
    for (let i = 0; i < 2; i++) noise(S, out, t + i * 0.03, { type: 'bandpass', f: 1000 - i * 250, q: 0.8, a: 0.001, tau: 0.012, peak: 0.6 - i * 0.2 })
  },
  // A pickaxe's clink, a bone rattle and a ghostly whoosh.
  clink(S, out, t) {
    partial(S, out, t, 3120, { a: 0.0003, tau: 0.04, peak: 0.35 })
    partial(S, out, t, 4870, { a: 0.0003, tau: 0.025, peak: 0.2 })
    BONE_RATTLE_S.forEach((dt, i) => noise(S, out, t + 0.02 + dt, { type: 'bandpass', f: 1900 - i * 120, q: 3, a: 0.0005, tau: 0.006, peak: 0.6 - i * 0.08 }))
    sweep(S, out, t + 0.06, 0.22, 500, 2200, 3, 0.35)
  },
}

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
  return {
    id: `kill.${sound}`,
    lengthS: fixed(body.lengthS),
    render(S, out, t, b) {
      body.render(S, out, t)
      const accent = G(S, ACCENT_GAIN)
      accent.connect(out)
      KILL_ACCENTS[SFX_COLOUR[b.biome].kill](S, accent, t, b)
    },
  }
}

export const RECIPES: readonly Recipe[] = [
  // The world's gun (`SFX_COLOUR`), the second variant a shade lower. Dry and short.
  { id: 'fire', variants: 2, lengthS: fixed(0.16), render(S, out, t, b, variant) {
    const gun = GUN_VOICES[SFX_COLOUR[b.biome].gun]
    gun.click(S, out, t)
    gun.body(S, out, t, variant ? 0.93 : 1)
  } },
  // Pickup guns (#185), each under the world's transient. Spread: a sawtooth buzz over a wide noise burst and a deeper punch.
  { id: 'fire.spread', lengthS: fixed(0.2), render(S, out, t, b) {
    gunClick(b)(S, out, t)
    noise(S, out, t, { type: 'lowpass', f: 2600, q: 0.6, a: 0.0005, tau: 0.03, peak: 0.8 })
    zap(S, out, t, 'sawtooth', 760, 120, 0.09, 0.03, 0.5)
    partial(S, out, t, 48, { a: 0.001, tau: 0.035, peak: 0.9, bend: 3, bendTau: 0.014 })
  } },
  // Rapid: a tight square tick an octave up.
  { id: 'fire.rapid', lengthS: fixed(0.08), render(S, out, t, b) {
    gunClick(b)(S, out, t)
    zap(S, out, t, 'square', 1900, 800, 0.03, 0.01, 0.5)
  } },
  // Piercing: a long falling triangle laser with a glassy top.
  { id: 'fire.piercing', lengthS: fixed(0.26), render(S, out, t, b) {
    gunClick(b)(S, out, t)
    zap(S, out, t, 'triangle', 2600, 380, 0.16, 0.05, 0.7)
    partial(S, out, t, 5200, { a: 0.0005, tau: 0.03, peak: 0.25, bend: 0.5, bendTau: 0.05 })
    partial(S, out, t, 70, { a: 0.001, tau: 0.03, peak: 0.6, bend: 2.5, bendTau: 0.012 })
  } },
  // Pickup shot: a glock run up the key and a bell on the octave.
  { id: 'pickup', lengthS: fixed(1.2), render(S, out, t, b) {
    run(S, out, 'glock', t, 0.05, 0.08, b, [0, 2, 4, 7], 1, 1)
    playInstrument(S, out, 'bell', t + 0.2, 0.3, keyNote(b.key, 7, 1), 0.8)
  } },
  // The world's hit tick.
  { id: 'hit', lengthS: fixed(0.08), render(S, out, t, b) {
    HIT_VOICES[SFX_COLOUR[b.biome].hit](S, out, t)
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
  // 2×: the world's two drums under the body.
  { id: 'kill.thump', lengthS: fixed(0.4), render(S, out, t, b) {
    const [low, high] = SFX_COLOUR[b.biome].thump
    hitDrum(S, out, low, t, 1)
    hitDrum(S, out, high, t, 0.5)
  } },
  // 3×: a coin ding in key (fifth, then octave) on the world's tier instrument.
  { id: 'kill.ring', lengthS: fixed(0.8), render(S, out, t, b) {
    const { inst, octave } = SFX_COLOUR[b.biome].tier
    playInstrument(S, out, inst, t, 0.1, keyNote(b.key, 4, octave + 1), 0.9)
    playInstrument(S, out, inst, t + 0.055, 0.2, keyNote(b.key, 7, octave + 1), 1)
  } },
  // 5×: a pinball payout run up the key (the FRENZY sting has the crash; one per kill would wash out the chain).
  { id: 'kill.payout', lengthS: fixed(0.7), render(S, out, t, b) {
    const { inst, octave } = SFX_COLOUR[b.biome].tier
    run(S, out, inst, t, 0.032, 0.06, b, [0, 2, 4, 7, 9], octave, 0.9)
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
  // Free the Whale (#1380): the freed whale's song, a low moan rising and a higher call falling away. The sea only.
  { id: 'whaleSong', lengthS: fixed(3.4), when: (b) => b.biome === 'ocean', render(S, out, t) {
    partial(S, out, t, 190, { a: 0.35, tau: 0.8, peak: 0.6, bend: 0.65, bendTau: 0.45 })
    partial(S, out, t, 380, { a: 0.35, tau: 0.6, peak: 0.12, bend: 0.65, bendTau: 0.45 })
    partial(S, out, t + 1.2, 330, { a: 0.25, tau: 0.9, peak: 0.4, bend: 1.35, bendTau: 0.6 })
  } },
  // The freed whale rams the Kraken (#1486): a deep body blow through the water, a kick and low tom under a sinking hum.
  { id: 'whaleRam', lengthS: fixed(1.2), when: (b) => b.biome === 'ocean', render(S, out, t) {
    hitDrum(S, out, 'kick', t, 1)
    hitDrum(S, out, 'tomlo', t + 0.02, 0.8)
    partial(S, out, t, 70, { type: 'triangle', a: 0.002, tau: 0.35, peak: 0.7, bend: 0.6, bendTau: 0.3 })
    noise(S, out, t, { type: 'lowpass', f: 400, q: 0.8, a: 0.004, tau: 0.25, peak: 0.4 })
  } },
  // The catch (#1393): the rope bites on the quickdraw, a taut low twang under the carabiner's snap. The gym only.
  { id: 'ropeBite', lengthS: fixed(0.6), when: (b) => b.biome === 'gym', render(S, out, t) {
    noise(S, out, t, { type: 'highpass', f: 3200, q: 0.8, a: 0.0004, tau: 0.012, peak: 0.7 })
    partial(S, out, t + 0.01, 110, { type: 'triangle', a: 0.002, tau: 0.18, peak: 0.8, bend: 0.85, bendTau: 0.12 })
    partial(S, out, t + 0.01, 220, { a: 0.002, tau: 0.1, peak: 0.3 })
    noise(S, out, t + 0.01, { type: 'bandpass', f: 500, q: 1.5, a: 0.002, tau: 0.08, peak: 0.5 })
  } },
  // The gym cheers the caught climber: a swell of voices (bandpassed noise) under two rising whoops.
  { id: 'cheer', lengthS: fixed(1.8), when: (b) => b.biome === 'gym', render(S, out, t) {
    noise(S, out, t + 0.05, { type: 'bandpass', f: 1100, q: 0.9, a: 0.25, tau: 0.5, peak: 0.45 })
    noise(S, out, t + 0.1, { type: 'bandpass', f: 2300, q: 1.2, a: 0.2, tau: 0.4, peak: 0.25 })
    partial(S, out, t + 0.1, 520, { a: 0.06, tau: 0.25, peak: 0.12, bend: 1.4, bendTau: 0.2 })
    partial(S, out, t + 0.35, 640, { a: 0.06, tau: 0.25, peak: 0.1, bend: 1.4, bendTau: 0.2 })
  } },
  // The fire alarm (#1475): the building's electric bell, a gong hammered 17 times a second, ringing three seconds, a
  // breath, then a second ring dying away. One set of inharmonic partials held the whole length, a hammer clatter of
  // high noise beside it, both swelled by every strike's envelope: a dozen nodes, not one set per strike. The gym only.
  { id: 'fireBell', lengthS: fixed(6), when: (b) => b.biome === 'gym', render(S, out, t) {
    const end = t + 5.4
    const ring = G(S)
    const clatter = G(S)
    ring.connect(out)
    clatter.connect(out)
    for (const [ratio, peak] of [[1, 0.5], [1.006, 0.25], [2.41, 0.35], [3.98, 0.2], [5.6, 0.1]]) {
      const o = O(S, 'sine', 980 * ratio, t, end)
      const g = G(S)
      g.gain.value = peak
      o.connect(g).connect(ring)
    }
    noiseSrc(S, t, end).connect(F(S, 'highpass', 3800, 0.7)).connect(clatter)
    ring.gain.setValueAtTime(0, t)
    clatter.gain.setValueAtTime(0, t)
    const strike = (at: number, amp: number) => {
      ring.gain.setTargetAtTime(amp, at, 0.002)
      ring.gain.setTargetAtTime(amp * 0.3, at + 0.008, 0.03)
      clatter.gain.setTargetAtTime(amp * 0.18, at, 0.001)
      clatter.gain.setTargetAtTime(0, at + 0.004, 0.008)
    }
    const period = 1 / 17
    for (let at = t; at < t + 3; at += period) strike(at, 1)
    for (let at = t + 3.45; at < t + 4.9; at += period) strike(at, 1 - 0.6 * ((at - t - 3.45) / 1.45))
    // Each ring's last strike rings on, the hammer stopped.
    ring.gain.setTargetAtTime(0, t + 3, 0.12)
    ring.gain.setTargetAtTime(0, t + 4.9, 0.15)
  } },
  // The Barker's Call (#1367): the showman's hand bell, rung twice, the octave then the fifth over it. Only a level the barker calls.
  { id: 'barkerBell', lengthS: fixed(1.1), when: (b) => b.barker, render(S, out, t, b) {
    playInstrument(S, out, 'bell', t, 0.25, keyNote(b.key, 0, 2), 0.9)
    playInstrument(S, out, 'bell', t + 0.14, 0.35, keyNote(b.key, 4, 2), 0.8)
  } },
  // The Bloom (#1418): the temple's horn, a conch-like low note two octaves down with a tuba under it, and the jungle's
  // rustle swelling under it as it grows. Only the jungle.
  { id: 'templeHorn', lengthS: fixed(5), when: (b) => b.biome === 'jungle', render(S, out, t, b) {
    playInstrument(S, out, 'horn', t, 2.4, keyNote(b.key, 0, -2), 0.9)
    playInstrument(S, out, 'tuba', t + 0.05, 2.2, keyNote(b.key, 0, -3), 0.6)
    playInstrument(S, out, 'horn', t + 1.4, 1.2, keyNote(b.key, 4, -2), 0.5)
    noise(S, out, t + 0.6, { type: 'bandpass', f: 2400, q: 0.7, a: 1.8, tau: 0.9, peak: 0.22 })
  } },
  // The clouds part (#1400): a roar of wind through a band of noise swept up and back down as the cloud sea tears, and a
  // pressure drop under it, a low sine falling away with a rumble of low noise. Only Sky Harbour's bank.
  { id: 'cloudTear', lengthS: fixed(3.6), when: (b) => b.biome === 'sky', render(S, out, t) {
    const roar = F(S, 'bandpass', 280, 0.9)
    const amp = G(S)
    roar.connect(amp).connect(out)
    roar.frequency.setValueAtTime(280, t)
    roar.frequency.exponentialRampToValueAtTime(1500, t + 1.1)
    roar.frequency.exponentialRampToValueAtTime(420, t + 3.4)
    amp.gain.setValueAtTime(0, t)
    amp.gain.linearRampToValueAtTime(0.8, t + 0.8)
    amp.gain.setTargetAtTime(0, t + 1.3, 0.6)
    noiseSrc(S, t, t + 3.6).connect(roar)
    partial(S, out, t, 34, { a: 0.2, tau: 0.9, peak: 0.7, bend: 2.2, bendTau: 0.7 })
    noise(S, out, t, { type: 'lowpass', f: 110, q: 0.7, a: 0.35, tau: 0.8, peak: 0.9 })
  } },
  // Echo (#1410): a sonar ping, a high sine with a quick bloom, and its faint return off the rock. The mine only.
  { id: 'echoPing', lengthS: fixed(1.1), when: (b) => b.biome === 'mine', render(S, out, t) {
    partial(S, out, t, 1660, { a: 0.003, tau: 0.2, peak: 0.7 })
    partial(S, out, t + 0.36, 1620, { a: 0.02, tau: 0.25, peak: 0.16 })
  } },
  // The Singing Geode's hum (#1413): a low drone on the crystal's note and its fifth, swelling as the car comes down the straight. The mine only.
  { id: 'geodeHum', lengthS: fixed(3.4), when: (b) => b.biome === 'mine', render(S, out, t) {
    partial(S, out, t, 98, { type: 'triangle', a: 2.2, tau: 0.5, peak: 0.6 })
    partial(S, out, t, 147, { a: 2.4, tau: 0.45, peak: 0.25 })
    partial(S, out, t + 0.4, 784, { a: 1.8, tau: 0.4, peak: 0.06 })
  } },
  // The geode sings (#1413): a deep resonant note with a long tail, then the crystals down the walls ringing after it, high
  // glassy partials coming in one after another as the wave runs out across the cavern. The mine only.
  { id: 'geodeSing', lengthS: fixed(5.5), when: (b) => b.biome === 'mine', render(S, out, t) {
    partial(S, out, t, 49, { type: 'triangle', a: 0.02, tau: 1.8, peak: 0.8 })
    partial(S, out, t, 98, { a: 0.01, tau: 1.6, peak: 0.55 })
    partial(S, out, t, 196, { a: 0.01, tau: 1.2, peak: 0.25 })
    partial(S, out, t, 271, { a: 0.005, tau: 0.7, peak: 0.12 })
    noise(S, out, t, { type: 'lowpass', f: 180, q: 0.8, a: 0.01, tau: 0.5, peak: 0.3 })
    const RING = [1568, 2349, 1976, 2637, 1760, 3136, 2093, 2794]
    for (let i = 0; i < RING.length; i++) {
      const at = t + 0.25 + i * 0.28
      partial(S, out, at, RING[i], { a: 0.002, tau: 0.6, peak: 0.12 * (1 - i * 0.07) })
      partial(S, out, at, RING[i] * 2.76, { a: 0.002, tau: 0.25, peak: 0.03 })
    }
  } },
  // The shelf breaks (#1384): a deep boom, the ice splitting in a run of sharp cracks, and a long groan falling under it.
  { id: 'iceBreak', lengthS: fixed(2.6), when: (b) => b.shelfBreak, render(S, out, t) {
    hitDrum(S, out, 'kick', t, 1)
    noise(S, out, t, { type: 'lowpass', f: 240, q: 0.6, a: 0.01, tau: 0.6, peak: 1 })
    for (let i = 0; i < 6; i++) noise(S, out, t + 0.02 + i * 0.07 + (i % 2) * 0.025, { type: 'highpass', f: 2400 + i * 260, q: 0.7, a: 0.0004, tau: 0.02, peak: 0.7 * (1 - i * 0.1) })
    partial(S, out, t + 0.15, 62, { type: 'triangle', a: 0.12, tau: 0.9, peak: 0.55, bend: 1.5, bendTau: 0.6 })
  } },
  // Ocean's Rogue Wave (#1375): a roar of surf swelling and brightening for the 5.5 s it takes to reach the crest the car
  // tops, then the lip's crash. The ocean only.
  { id: 'rogueWave', lengthS: fixed(7.5), when: (b) => b.biome === 'ocean', render(S, out, t) {
    const crest = t + 5.5
    const lp = F(S, 'lowpass', 220, 0.7)
    lp.frequency.setValueAtTime(220, t)
    lp.frequency.exponentialRampToValueAtTime(1800, crest)
    lp.frequency.exponentialRampToValueAtTime(500, crest + 1.8)
    const g = G(S)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.25, t + 2.5)
    g.gain.linearRampToValueAtTime(0.9, crest)
    g.gain.exponentialRampToValueAtTime(0.001, crest + 1.9)
    noiseSrc(S, t, crest + 2).connect(lp).connect(g).connect(out)
    partial(S, out, t + 1.5, 48, { type: 'triangle', a: 3.8, tau: 0.6, peak: 0.5 })
    noise(S, out, crest, { type: 'bandpass', f: 1400, q: 0.6, a: 0.01, tau: 0.45, peak: 0.8 })
    hitDrum(S, out, 'kick', crest, 0.6)
  } },
  // The Overflow (#1386): the lava starting to rise over the plain, a deep rumble under the music, swelling for 4 s, rolling
  // with a slow pulse and dying away as the lake slows. Only a level that overflows.
  { id: 'overflowRumble', lengthS: fixed(11), when: (b) => b.overflow, render(S, out, t) {
    const lp = F(S, 'lowpass', 110, 0.9)
    lp.frequency.setValueAtTime(70, t)
    lp.frequency.exponentialRampToValueAtTime(160, t + 4)
    lp.frequency.exponentialRampToValueAtTime(80, t + 10.5)
    const g = G(S)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.8, t + 4)
    for (let i = 1; i <= 6; i++) g.gain.linearRampToValueAtTime(i % 2 ? 0.55 : 0.75, t + 4 + i)
    g.gain.exponentialRampToValueAtTime(0.001, t + 10.8)
    noiseSrc(S, t, t + 11).connect(lp).connect(g).connect(out)
    partial(S, out, t, 41, { type: 'sine', a: 3, tau: 3, peak: 0.45 })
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
  // The tow (#1891), in the Golden Blimp's fairground metal: the Theme Park's (its world's tow, the blimp's or its carrier's). The catch: the hook's clank on the car (an anvil over a low
  // thud and the hook's own inharmonic ring), then the cable twanging taut, settling down onto its note, a thin zing over it.
  { id: 'towGrapple', lengthS: fixed(1.1), when: (b) => b.biome === 'themePark', render(S, out, t) {
    hitDrum(S, out, 'anvil', t, 1)
    partial(S, out, t, 70, { type: 'triangle', a: 0.002, tau: 0.12, peak: 0.5, bend: 1.4, bendTau: 0.04 })
    for (const [f, tau, peak] of [[340, 0.05, 0.3], [910, 0.09, 0.22], [1530, 0.06, 0.14]]) partial(S, out, t, f, { type: f < 400 ? 'square' : 'sine', a: 0.001, tau, peak })
    noise(S, out, t, { type: 'bandpass', f: 2200, q: 2, a: 0.0005, tau: 0.015, peak: 0.6 })
    for (const [n, peak] of [[1, 0.55], [2, 0.3], [3, 0.16]]) partial(S, out, t + 0.03, 98 * n, { type: 'triangle', a: 0.003, tau: 0.42 / n, peak, bend: 1.12, bendTau: 0.06 })
    partial(S, out, t + 0.03, 2400, { a: 0.004, tau: 0.22, peak: 0.05, bend: 1.25, bendTau: 0.1 })
  } },
  // The car hanging on the line: two stick-slip creaks of the hook in its eye (a slow pulse train through a narrow band,
  // its pulses speeding or slowing as the load shifts) over the cable's low strain. Folded into a loop the tow holds.
  { id: 'towStrain', lengthS: fixed(3), loopS: fixed(2.4), when: (b) => b.biome === 'themePark', render(S, out, t) {
    pour(S, out, t, t + 2.4, { type: 'bandpass', fromHz: 120, toHz: 150, q: 1.2, peak: 0.35, rise: 0.25, fadeTau: 0.08 })
    const creaks = [[0.15, 0.6, 38, 52, 640, 1], [1.35, 0.45, 47, 40, 900, 0.7]] as const
    for (const [at, s, fromHz, toHz, bandHz, peak] of creaks) {
      const pulses = O(S, 'sawtooth', fromHz, t + at, t + at + s + 0.05)
      pulses.frequency.setValueAtTime(fromHz, t + at)
      pulses.frequency.linearRampToValueAtTime(toHz, t + at + s)
      const g = G(S)
      g.gain.setValueAtTime(0, t + at)
      g.gain.linearRampToValueAtTime(peak, t + at + s * 0.3)
      g.gain.linearRampToValueAtTime(peak * 0.6, t + at + s * 0.8)
      g.gain.linearRampToValueAtTime(0, t + at + s)
      pulses.connect(F(S, 'bandpass', bandHz, 5)).connect(g).connect(out)
      pulses.connect(F(S, 'bandpass', bandHz * 2.1, 7)).connect(g)
    }
  } },
  // The gondola's hatch: the prize wheel's ratchet as its doors swing, then the stall's bell on the fifth with a glint on
  // the sixth over it (variant 0, open); shut, three clicks and the latch's thunk (variant 1).
  { id: 'towHatch', variants: 2, lengthS: fixed(0.8), when: (b) => b.biome === 'themePark', render(S, out, t, b, v) {
    const clicks = v ? 3 : 7
    for (let i = 0; i < clicks; i++) noise(S, out, t + i * 0.035, { type: 'highpass', f: 3000, q: 0.8, a: 0.0003, tau: 0.006, peak: 0.6 * (1 - i * 0.07) })
    if (v) {
      const at = t + clicks * 0.035
      partial(S, out, at, 180, { type: 'triangle', a: 0.001, tau: 0.04, peak: 0.6 })
      noise(S, out, at, { type: 'bandpass', f: 900, q: 1.5, a: 0.0005, tau: 0.02, peak: 0.4 })
      return
    }
    playInstrument(S, out, 'bell', t + 0.26, 0.3, keyNote(b.key, 7, 1), 0.8)
    playInstrument(S, out, 'glock', t + 0.3, 0.1, keyNote(b.key, 9, 2), 0.35)
  } },
  // The car set down: both bogies' wheels landing on the rails a beat apart, a thump and the rail's ring, a rattle after.
  { id: 'towSetDown', lengthS: fixed(0.9), when: (b) => b.biome === 'themePark', render(S, out, t) {
    for (const [at, amp] of [[0, 1], [0.07, 0.7]]) {
      hitDrum(S, out, 'tomlo', t + at, amp)
      for (const [f, tau, peak] of [[620, 0.12, 0.25], [1475, 0.08, 0.15], [2310, 0.05, 0.1]]) partial(S, out, t + at, f, { a: 0.001, tau, peak: peak * amp })
      noise(S, out, t + at, { type: 'lowpass', f: 300, q: 0.7, a: 0.002, tau: 0.08, peak: 0.6 * amp })
    }
    for (let i = 0; i < 4; i++) noise(S, out, t + 0.12 + i * 0.045 + (i % 2) * 0.012, { type: 'highpass', f: 2600, q: 0.8, a: 0.0003, tau: 0.008, peak: 0.25 * (1 - i * 0.18) })
  } },
  // The hook let go: its latch clicks, its spring sproings up, and the line whips up and away.
  { id: 'towRelease', lengthS: fixed(0.8), when: (b) => b.biome === 'themePark', render(S, out, t) {
    noise(S, out, t, { type: 'highpass', f: 4000, q: 0.7, a: 0.0003, tau: 0.006, peak: 0.6 })
    partial(S, out, t + 0.01, 260, { type: 'triangle', a: 0.002, tau: 0.22, peak: 0.45, bend: 0.6, bendTau: 0.07 })
    partial(S, out, t + 0.01, 520, { a: 0.002, tau: 0.12, peak: 0.18, bend: 0.6, bendTau: 0.07 })
    hitDrum(S, out, 'whip', t + 0.05, 0.8)
    sweep(S, out, t + 0.05, 0.35, 900, 4200, 2, 0.3)
  } },
  // The Golden Blimp down (#1890): the gondola's thump into the ground, the gasbag's frame crumpling in a run of crinkles
  // over a falling groan, and its propeller's engine coughing out.
  { id: 'blimpCrash', lengthS: fixed(2.8), when: (b) => b.biome === 'themePark' && b.boss, render(S, out, t) {
    hitDrum(S, out, 'kick', t, 1)
    hitDrum(S, out, 'tomlo', t + 0.02, 0.9)
    noise(S, out, t, { type: 'lowpass', f: 220, q: 0.7, a: 0.004, tau: 0.45, peak: 0.8 })
    const rng = createRng(1891)
    for (let at = 0.02; at < 1.1; at += 0.025 + rng() * 0.06) {
      noise(S, out, t + at, { type: 'bandpass', f: 1400 + rng() * 3600, q: 2, a: 0.0005, tau: 0.01 + rng() * 0.02, peak: 0.45 * (1 - at / 1.3) })
    }
    const groan = O(S, 'sawtooth', 34, t + 0.05, t + 1.5)
    groan.frequency.setValueAtTime(34, t + 0.05)
    groan.frequency.linearRampToValueAtTime(22, t + 1.4)
    const g = G(S)
    g.gain.setValueAtTime(0, t + 0.05)
    g.gain.linearRampToValueAtTime(0.5, t + 0.3)
    g.gain.linearRampToValueAtTime(0, t + 1.45)
    groan.connect(F(S, 'bandpass', 420, 4)).connect(g).connect(out)
    for (const [at, peak] of [[0.5, 0.7], [0.78, 0.55], [1.15, 0.45], [1.7, 0.3], [2.2, 0.2]]) {
      noise(S, out, t + at, { type: 'lowpass', f: 380, q: 1.2, a: 0.003, tau: 0.05, peak })
      partial(S, out, t + at, 62, { type: 'square', a: 0.002, tau: 0.04, peak: peak * 0.25 })
    }
  } },
  // Countdown: Ready / Set on the tonic, GO an octave up with the fifth and a crash.
  { id: 'countReady', lengthS: fixed(0.35), render(S, out, t, b) {
    playInstrument(S, out, 'chip', t, 0.12, keyNote(b.key, 0, 1), 1)
  } },
  { id: 'countGo', lengthS: fixed(0.9), render(S, out, t, b) {
    chord(S, out, 'chip', t, 0.35, b, [0, 4, 7], 1, 1.4)
    hitDrum(S, out, 'crash', t, 0.4)
  } },
  ...AMBIENCE_RECIPES,
]
