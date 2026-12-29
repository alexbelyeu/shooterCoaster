/** The arcade SFX drawn with the score engine's own instruments; musical ones in scale degrees of the level score's key. */
import type { BiomeType } from '@/types/level'
import {
  ARCADE_SOUNDS, keyNote, WHISTLE_LENGTHS_S, FIREWORK_SFX, type ArcadeSoundId, type KillSound, type MusicKey,
} from '../sfxDesign'
import { SFX_COLOUR, type GunVoice, type HitVoice, type KillAccent } from '../sfxColour'
import { createRng } from '@/utils/rng'
import { hitDrum, playInstrument, toolbox, type SynthCore } from '../scrim/synth'
import { FANFARE, bandFor, chord, run, type CueSet } from './cues'
import { AMBIENCE_RECIPES, pour, type WorldAmbience } from './ambience'
import { flecks, glide, hiss, layers, puff, ring, strike, thump, tone, type Layer, type Voice } from './layers'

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
  /** The level's ice shelf breaks (`LevelConfig.mechanics.shelfBreak`, #1384). */
  shelfBreak: boolean
  /** The level's lava overflows (`LevelConfig.mechanics.overflow`, #1386). */
  overflow: boolean
  /** The level has a dune slip (a `slip` wave, #1364). */
  duneSlip: boolean
}

/** With every kill and UI sound, what a ride can play in its first seconds: the loading screen waits for these alone, so each second here is a longer first wait (#2996). */
const OPENING_SOUNDS: ReadonlySet<ArcadeSoundId> = new Set<ArcadeSoundId>([
  'fire', 'fire.spread', 'fire.rapid', 'fire.piercing', 'fire.prize', 'pickup', 'hit', 'miss', 'comboBreak', 'penalty', 'waveTell',
  'rideLaunch', 'rideChain', 'trackSwitch', 'jellyCharge', 'jellyPop',
])
export const isUiSound = (id: ArcadeSoundId) => ARCADE_SOUNDS[id].bus === 'ui'
export const isOpeningSound = (id: ArcadeSoundId) => OPENING_SOUNDS.has(id) || id.startsWith('kill.') || isUiSound(id)

export interface Recipe {
  id: ArcadeSoundId
  /** At most; the bake fades it shut there and trims the silence. */
  lengthS: (b: BakeSpec, variant: number) => number
  render: (S: SynthCore, out: AudioNode, t: number, b: BakeSpec, variant: number) => void
  variants?: number
  loopS?: (b: BakeSpec) => number
  when?: (b: BakeSpec) => boolean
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

/** Not the menus' bank: only a level hands out a prize gun. */
const inLevel = (b: BakeSpec) => !!b.ambience
const onTow = (b: BakeSpec) => b.biome === 'themePark'

/** A sawtooth gliding `from`→`to` over `len`, through parallel bandpasses, its gain ramping through `env` (share of `len`, level). */
function saw(S: SynthCore, out: AudioNode, t: number, len: number, from: number, to: number, env: readonly (readonly [number, number])[], bands: readonly (readonly [number, number])[]) {
  const o = O(S, 'sawtooth', from, t, t + len + 0.05)
  o.frequency.setValueAtTime(from, t)
  o.frequency.linearRampToValueAtTime(to, t + len)
  const g = G(S)
  g.gain.setValueAtTime(0, t)
  for (const [k, v] of env) g.gain.linearRampToValueAtTime(v, t + len * k)
  g.connect(out)
  for (const [hz, q] of bands) o.connect(F(S, 'bandpass', hz, q)).connect(g)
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

const fixed = (s: number) => () => s
/** The world's set, or level 1's `FANFARE` for a bank baked without its ambience (the title, the results, a world not loaded yet). */
const cues = (b: BakeSpec): CueSet => b.ambience?.cues ?? FANFARE
/** A recipe that is one of them. */
const cue = (id: Exclude<keyof CueSet, 'star'>): Recipe['render'] => (S, out, t, b) => cues(b)[id](bandFor(S, out, t, b), b)
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)

/** A falling zap, the other shape a gun is built from (`layers.ts`). */
const fall = (type: OscillatorType, from: number, to: number, sweepS: number, tau: number, peak: number): Layer =>
  (S, out, t, k) => zap(S, out, t, type, from * k, to * k, sweepS, tau, peak)

/** Each world's gun (#1445): a transient (`click`, which the pickup guns take too), then a body and a short tail; `prize`, its prize gun's body (#2426). All gone in 150 ms; guns stay dry. */
const GUN_VOICES: Record<GunVoice, { click: Voice; body: Voice; prize: Voice }> = {
  // The blaster: a click, a square zap falling 1.1 kHz → 170 Hz, a sub punch and a breath of air.
  blaster: {
    click: [hiss('highpass', 3500, 0.7, 0.0005, 0.003, 0.9)],
    body: [
      fall('square', 1100, 170, 0.06, 0.02, 0.55),
      tone('sine', 58, 0.001, 0.026, 0.8, 3, 0.012),
      hiss('bandpass', 2200, 1.2, 0.001, 0.016, 0.35, 0.004),
    ],
    // Confetti: a party popper's cork, then paper streamers fluttering out.
    prize: [thump(185), ...flecks('bandpass', 5200, 3)],
  },
  // A six-gun: a hard crack, a wooden bark, a thin ricochet whine falling off it.
  sixgun: {
    click: [hiss('highpass', 2400, 0.9, 0.0003, 0.004, 1)],
    body: [
      hiss('bandpass', 950, 2.2, 0.0008, 0.012, 0.85, 0.002),
      tone('sine', 72, 0.001, 0.02, 0.75, 2.6, 0.01),
      tone('triangle', 2300, 0.002, 0.018, 0.22, 1.45, 0.03, 0.012),
    ],
    // The Sidewinder: a rattlesnake's rattle over a slither down.
    prize: [glide('triangle', 420, 3, 0.7), ...flecks('bandpass', 3400, 3)],
  },
  // A wet bloop: a rising sine bubble over a soft square drop.
  bubble: {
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
  // Glassy and light: a very high snap, a bright triangle zap, inharmonic glass partials and only a breath of low end.
  icicle: {
    click: [hiss('highpass', 6500, 0.8, 0.0003, 0.003, 1)],
    body: [
      fall('triangle', 3400, 950, 0.05, 0.016, 0.6),
      tone('sine', 5300, 0.0005, 0.014, 0.3),
      tone('sine', 7450, 0.0005, 0.009, 0.2),
      tone('sine', 110, 0.001, 0.014, 0.4, 2, 0.008),
    ],
    // The Snowball: a soft heavy whump and the snow's crunch, nothing that rings.
    prize: [thump(96), puff('lowpass', 520, 0.002, 1), ...flecks('bandpass', 1900, 2)],
  },
  // Heavy and gritty: a grinding transient, a low sawtooth fall, a deep sub and a hammer's metal ring.
  forge: {
    click: [hiss('bandpass', 1800, 0.7, 0.0005, 0.005, 1)],
    body: [
      fall('sawtooth', 620, 95, 0.07, 0.02, 0.7),
      tone('sine', 46, 0.001, 0.024, 0.95, 3, 0.012),
      tone('sine', 1260, 0.0005, 0.012, 0.22),
      tone('sine', 1830, 0.0005, 0.009, 0.16),
    ],
    // Wildfire: a gout of flame that swells after the strike, a low growl, embers cracking.
    prize: [puff('bandpass', 620, 0.014, 3), glide('sawtooth', 72, 3, 1), ...flecks('bandpass', 4200, 3)],
  },
  // A rubber band's thwip: a clap's three slaps, a fast-falling sine snap and a snare's crack.
  rubber: {
    click: [
      hiss('bandpass', 1250, 1.1, 0.0005, 0.003, 0.85),
      hiss('bandpass', 1250, 1.1, 0.0005, 0.003, 0.7, 0.006),
      hiss('bandpass', 1250, 1.1, 0.0005, 0.003, 0.55, 0.012),
    ],
    body: [
      tone('sine', 210, 0.001, 0.02, 0.85, 3.2, 0.008),
      hiss('highpass', 2200, 0.6, 0.001, 0.012, 0.45, 0.002),
      tone('triangle', 330, 0.001, 0.012, 0.3),
    ],
    // The Chalk Line: the taut string snapped, a puff of chalk off it.
    prize: [glide('sawtooth', 294, 1.5, 0.5), ring('triangle', 882), puff('highpass', 4800, 0.004, 0.4)],
  },
  // Crushed and filtered: a band-limited tick, a muffled square zap and a narrow telephone-band crackle.
  lofi: {
    click: [hiss('bandpass', 2800, 2.4, 0.0005, 0.003, 1)],
    body: [
      fall('square', 820, 150, 0.06, 0.018, 0.45),
      hiss('bandpass', 1500, 3, 0.001, 0.014, 0.45, 0.003),
      tone('sine', 55, 0.001, 0.022, 0.75, 2.5, 0.012),
    ],
    // The Live Wire: a spark jumping up, two close tones buzzing against each other, crackle.
    prize: [glide('sawtooth', 2600, 0.15, 0.4), ring('square', 1976, 0.2), ring('square', 2093, 0.2), ring('sawtooth', 100, 0.6), ...flecks('highpass', 6000, 2)],
  },
  // A blowpipe: a breathy puff, a hollow wooden knock and a soft thud.
  blowpipe: {
    click: [hiss('bandpass', 1700, 0.7, 0.003, 0.008, 0.9)],
    body: [
      tone('triangle', 540, 0.001, 0.016, 0.75, 0, 0, 0.002),
      tone('sine', 1490, 0.0005, 0.008, 0.3, 0, 0, 0.002),
      tone('sine', 85, 0.001, 0.02, 0.6, 1.8, 0.01),
    ],
    // The Twin Fang: two darts a hair apart, the second a fourth lower.
    prize: [ring('triangle', 880, 0.9), ring('triangle', 660, 0.9, 0.03), ...flecks('bandpass', 2600, 2), thump(110)],
  },
  // A flintlock: the flint's snap, a powder whoomph and a low boom.
  flintlock: {
    click: [hiss('highpass', 5200, 0.7, 0.0003, 0.002, 0.9)],
    body: [
      hiss('lowpass', 1300, 0.6, 0.002, 0.018, 0.95, 0.004),
      tone('sine', 50, 0.002, 0.022, 0.85, 2.6, 0.012, 0.004),
      hiss('bandpass', 3000, 1, 0.001, 0.01, 0.35, 0.004),
    ],
    // The Skyrocket: the fuse's fizz and a whistle climbing off a small thump.
    prize: [thump(150), glide('triangle', 3200, 0.4, 1), puff('bandpass', 3800, 0.004, 2)],
  },
  // A pickaxe on ore: a hard metallic clink, a puff of rock dust and a dull thud.
  pickaxe: {
    click: [
      tone('sine', 3150, 0.0003, 0.012, 0.6),
      tone('sine', 4870, 0.0003, 0.007, 0.4),
    ],
    body: [
      hiss('lowpass', 900, 0.7, 0.001, 0.016, 0.8, 0.002),
      tone('sine', 66, 0.001, 0.02, 0.75, 2, 0.012),
      hiss('bandpass', 2600, 1.5, 0.002, 0.01, 0.25, 0.01),
    ],
    // The Canary: two quick chirps, the second higher, over a hollow knock.
    prize: [glide('sine', 2100, 0.7, 0.7), glide('sine', 2800, 0.7, 0.6, 0.03), ring('triangle', 330, 0.7)],
  },
}

const gunOf = (b: BakeSpec) => GUN_VOICES[SFX_COLOUR[b.biome].gun]

/** Each world's hit tick (#1445): short, high and dry, under the kills. */
const HIT_VOICES: Record<HitVoice, Voice> = {
  // A bright metallic tink.
  tink: [
    tone('sine', 2900, 0.0005, 0.014, 0.6),
    tone('sine', 4350, 0.0005, 0.008, 0.35),
    tone('triangle', 1450, 0.0005, 0.01, 0.3),
    hiss('bandpass', 6000, 1.5, 0.0005, 0.004, 0.5),
  ],
  // A ricochet's falling ping.
  ricochet: [
    hiss('highpass', 4500, 0.7, 0.0003, 0.003, 0.6),
    tone('triangle', 2500, 0.001, 0.018, 0.6, 1.6, 0.02),
  ],
  // A drop into water: a sine rising fast.
  plip: [
    tone('sine', 1900, 0.0008, 0.016, 0.7, 0.45, 0.008),
    hiss('highpass', 6000, 0.5, 0.0005, 0.003, 0.3),
  ],
  // Struck glass: high inharmonic partials.
  glass: [
    tone('sine', 4100, 0.0004, 0.02, 0.55),
    tone('sine', 6150, 0.0004, 0.012, 0.35),
    tone('sine', 8900, 0.0004, 0.008, 0.25),
  ],
  // Iron on iron, lower and denser than the tink.
  clank: [
    tone('triangle', 1240, 0.0005, 0.014, 0.55),
    tone('sine', 1770, 0.0005, 0.011, 0.4),
    tone('sine', 2950, 0.0005, 0.008, 0.3),
    hiss('bandpass', 3000, 1.2, 0.0005, 0.005, 0.5),
  ],
  // A rubber smack: a slap of noise and a short square bump.
  smack: [
    hiss('bandpass', 1500, 1.4, 0.0005, 0.007, 0.9),
    tone('square', 620, 0.0005, 0.01, 0.25, 1.7, 0.006),
  ],
  // A filtered rim tick.
  rimtick: [
    tone('triangle', 1700, 0.0005, 0.008, 0.6),
    hiss('bandpass', 2400, 4, 0.0005, 0.007, 0.8),
  ],
  // A wood block, high.
  woodblock: [
    tone('sine', 1180, 0.0005, 0.014, 0.7),
    tone('sine', 3200, 0.0005, 0.006, 0.25),
    hiss('bandpass', 1200, 5, 0.0005, 0.008, 0.3),
  ],
  // A taut stay plucked by the round: a short twang and a timber knock.
  rope: [
    tone('sawtooth', 690, 0.0005, 0.014, 0.3, 1.08, 0.01),
    tone('sine', 1660, 0.0005, 0.01, 0.4),
    hiss('bandpass', 2600, 1.5, 0.0005, 0.005, 0.55),
  ],
  // A chip off rock: a dull tick and grit.
  stone: [
    hiss('lowpass', 2600, 0.8, 0.0005, 0.007, 0.9),
    tone('sine', 940, 0.0005, 0.009, 0.45),
    tone('sine', 2750, 0.0005, 0.005, 0.3),
  ],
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
    strike([
      tone('sine', 940, 0.0005, 0.09, 0.45),
      tone('sine', 2590, 0.0005, 0.05, 0.3),
      tone('sine', 4120, 0.0005, 0.03, 0.2),
      hiss('highpass', 4800, 0.5, 0.025, 0.07, 0.5, 0.03),
    ], S, out, t)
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
const KILL_BODIES: Record<KillSound, { lengthS: number; voice: Voice }> = {
  // Balloon: a rubbery snap, a pitched plip and a punch.
  pop: { lengthS: 0.45, voice: [
    hiss('highpass', 5000, 0.5, 0.0005, 0.012, 0.7),
    hiss('bandpass', 1600, 0.6, 0.0005, 0.035, 1),
    tone('triangle', 1320, 0.001, 0.06, 0.45, 1.5, 0.015),
    tone('sine', 95, 0.001, 0.05, 0.8, 2.2, 0.01),
  ] },
  // Bird: a burst of wing flaps falling in pitch.
  flutter: { lengthS: 0.4, voice: [
    ...layers(6, (i) => hiss('bandpass', 1250 - i * 110, 1.1, 0.002, 0.012, 0.85 * (1 - i * 0.12), i * 0.026)),
    hiss('highpass', 4000, 0.5, 0.0005, 0.01, 0.6),
    tone('triangle', 760, 0.001, 0.04, 0.35, 1.3, 0.02),
    tone('sine', 110, 0.001, 0.045, 0.7, 2, 0.01),
  ] },
  // Stone, snow, scale: a tight low crunch with grit.
  crunch: { lengthS: 0.4, voice: [
    ...layers(4, (i) => hiss('lowpass', 2200 - i * 300, 0.7, 0.0005, 0.02, 0.9 - i * 0.15, i * 0.011)),
    tone('triangle', 230, 0.001, 0.07, 0.6, 1.4, 0.02),
    tone('sine', 72, 0.002, 0.08, 0.9, 2, 0.015),
  ] },
  // Water: a splash wash with falling bubbles.
  splash: { lengthS: 0.55, voice: [
    hiss('lowpass', 3200, 0.5, 0.002, 0.11, 0.85),
    hiss('highpass', 5000, 0.5, 0.001, 0.04, 0.45),
    ...layers(4, (i) => tone('sine', 980 - i * 140, 0.002, 0.03, 0.35, 0.6, 0.02, 0.02 + i * 0.045)),
    tone('sine', 90, 0.002, 0.06, 0.7, 2, 0.012),
  ] },
  // Fire: a flare of hiss over a dull thump.
  hiss: { lengthS: 0.55, voice: [
    hiss('highpass', 3800, 0.5, 0.003, 0.13, 0.75),
    hiss('bandpass', 1400, 0.8, 0.001, 0.04, 0.7),
    tone('sine', 2600, 0.001, 0.02, 0.25),
    tone('sine', 80, 0.002, 0.06, 0.8, 2.4, 0.012),
  ] },
  // Climber: a dry toy pop off the wall, then a soft puff of chalk dust.
  chalk: { lengthS: 0.5, voice: [
    hiss('bandpass', 2100, 0.9, 0.0005, 0.018, 0.9),
    tone('triangle', 880, 0.001, 0.03, 0.4, 1.4, 0.012),
    tone('sine', 120, 0.001, 0.04, 0.7, 2, 0.01),
    hiss('highpass', 4500, 0.4, 0.02, 0.12, 0.5, 0.012),
    hiss('bandpass', 900, 0.5, 0.015, 0.08, 0.3, 0.012),
  ] },
  // Lanternfly: the stomp's crisp shell snap, a papery rustle of wings and a soft tick.
  snap: { lengthS: 0.35, voice: [
    hiss('highpass', 3200, 0.7, 0.0003, 0.008, 0.9),
    tone('triangle', 2200, 0.0005, 0.015, 0.4, 1.6, 0.006),
    ...layers(4, (i) => hiss('bandpass', 2600 - i * 260, 1.4, 0.002, 0.01, 0.5 * (1 - i * 0.18), 0.015 + i * 0.022)),
    tone('sine', 140, 0.001, 0.03, 0.55, 2, 0.008),
  ] },
  // Rat: a rubber toy's two-note squeak rising, a soft pop and a puff of fur.
  squeak: { lengthS: 0.4, voice: [
    tone('triangle', 1900, 0.002, 0.035, 0.45, 0.6, 0.02),
    tone('triangle', 2500, 0.002, 0.045, 0.4, 0.65, 0.025, 0.06),
    hiss('bandpass', 1800, 0.8, 0.0005, 0.015, 0.7),
    tone('sine', 130, 0.001, 0.04, 0.6, 2, 0.01),
    hiss('highpass', 4000, 0.4, 0.01, 0.07, 0.35, 0.01),
  ] },
  // Billboard bot: a tube's pop, the lit panel cracking and a tinkle of glass falling.
  shatter: { lengthS: 0.5, voice: [
    hiss('highpass', 4200, 0.6, 0.0003, 0.02, 0.85),
    tone('sine', 110, 0.001, 0.04, 0.6, 2, 0.01),
    ...layers(5, (i) => tone('sine', 3400 + ((i * 1370) % 2100), 0.0005, 0.03, 0.28 * (1 - i * 0.12), 0, 0, 0.02 + i * 0.03)),
    hiss('bandpass', 6500, 1.2, 0.004, 0.08, 0.4, 0.015),
  ] },
  // Storm puff: an electric crackle, a falling zap and a soft roll of toy thunder under it.
  zap: { lengthS: 0.6, voice: [
    ...layers(5, (i) => hiss('highpass', 3600 + i * 300, 0.7, 0.0003, 0.007, 0.85 * (1 - i * 0.12), i * 0.017 + (i % 2) * 0.006)),
    tone('square', 900, 0.001, 0.05, 0.18, 2.5, 0.05),
    hiss('lowpass', 380, 0.6, 0.03, 0.16, 0.6, 0.03),
    tone('sine', 85, 0.002, 0.07, 0.75, 2, 0.012),
  ] },
}

function killBody(sound: KillSound): Recipe {
  const body = KILL_BODIES[sound]
  return {
    id: `kill.${sound}`,
    lengthS: fixed(body.lengthS),
    render(S, out, t, b) {
      strike(body.voice, S, out, t)
      const accent = G(S, ACCENT_GAIN)
      accent.connect(out)
      KILL_ACCENTS[SFX_COLOUR[b.biome].kill](S, accent, t, b)
    },
  }
}

export const RECIPES: readonly Recipe[] = [
  // The world's gun (`SFX_COLOUR`), the second variant a shade lower. Dry and short.
  { id: 'fire', variants: 2, lengthS: fixed(0.16), render(S, out, t, b, variant) {
    const gun = gunOf(b)
    strike(gun.click, S, out, t)
    strike(gun.body, S, out, t, variant ? 0.93 : 1)
  } },
  // Pickup guns (#185), each under the world's transient. Spread: a sawtooth buzz over a wide noise burst and a deeper punch.
  { id: 'fire.spread', lengthS: fixed(0.2), render(S, out, t, b) {
    strike([
      ...gunOf(b).click,
      hiss('lowpass', 2600, 0.6, 0.0005, 0.03, 0.8),
      fall('sawtooth', 760, 120, 0.09, 0.03, 0.5),
      tone('sine', 48, 0.001, 0.035, 0.9, 3, 0.014),
    ], S, out, t)
  } },
  // Rapid: a tight square tick an octave up.
  { id: 'fire.rapid', lengthS: fixed(0.08), render(S, out, t, b) {
    strike([...gunOf(b).click, fall('square', 1900, 800, 0.03, 0.01, 0.5)], S, out, t)
  } },
  // Piercing: a long falling triangle laser with a glassy top.
  { id: 'fire.piercing', lengthS: fixed(0.26), render(S, out, t, b) {
    strike([
      ...gunOf(b).click,
      fall('triangle', 2600, 380, 0.16, 0.05, 0.7),
      tone('sine', 5200, 0.0005, 0.03, 0.25, 0.5, 0.05),
      tone('sine', 70, 0.001, 0.03, 0.6, 2.5, 0.012),
    ], S, out, t)
  } },
  // Pickup shot: the world's run up the key (`cues.ts`).
  { id: 'pickup', lengthS: fixed(1.2), render: cue('pickup') },
  // The world's hit tick.
  { id: 'hit', lengthS: fixed(0.08), render(S, out, t, b) {
    strike(HIT_VOICES[SFX_COLOUR[b.biome].hit], S, out, t)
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
  // The world's cues (#1447, `cues.ts`): FRENZY's two beats and its looping one-bar lift, the wave tell's two beats, all on the beat.
  { id: 'frenzy', lengthS: (b) => b.beatS * 2 + 1.2, render: cue('frenzy') },
  { id: 'frenzyLift', lengthS: (b) => b.beatS * b.beats + 0.6, loopS: (b) => b.beatS * b.beats, render: cue('lift') },
  { id: 'waveTell', lengthS: (b) => b.beatS * 2 + 0.9, render: cue('tell') },
  // The Showstopper (#2367): a shell drops down the mortar and its fuse catches, two notes up to the tonic.
  { id: 'showstopperLoad', lengthS: fixed(0.9), when: (b) => b.boss, render(S, out, t, b) {
    partial(S, out, t, 120, { a: 0.001, tau: 0.05, peak: 1, bend: 1.8, bendTau: 0.02 })
    noise(S, out, t, { type: 'bandpass', f: 700, q: 2, a: 0.0005, tau: 0.02, peak: 0.8 })
    for (const [i, deg] of [4, 7].entries()) partial(S, out, t + 0.12 + i * 0.12, hz(keyNote(b.key, deg, 1)), { type: 'triangle', a: 0.002, tau: 0.09, peak: 0.6 })
    noise(S, out, t + 0.1, { type: 'highpass', f: 5000, q: 0.5, a: 0.15, tau: 0.13, peak: 0.3 })
  } },
  // Its blast: a crack, a body falling to the sub, a roll away, sparks.
  { id: 'showstopper', lengthS: fixed(2.2), when: (b) => b.boss, render(S, out, t) {
    strike([
      hiss('highpass', 2200, 0.7, 0.0005, 0.018, 0.9),
      hiss('bandpass', 900, 0.6, 0.001, 0.07, 1),
      tone('sine', 46, 0.002, 0.3, 1.2, 3.5, 0.05),
      hiss('lowpass', 420, 0.5, 0.01, 0.45, 0.8),
      ...layers(12, (i) => hiss('highpass', 5000, 0.5, 0.0005, 0.012, 0.3 - i * 0.02, 0.3 + i * 0.08 + (i % 3) * 0.023)),
    ], S, out, t)
  } },
  { id: 'showstopperSting', lengthS: (b) => b.beatS * 2 + 1.2, when: (b) => b.boss, render: cue('showstopper') },
  // The Golden Blimp's balloon: the pop, then coins up the key and a bell on the octave.
  { id: 'goldenBalloon', lengthS: fixed(1.4), when: (b) => b.boss, render(S, out, t, b) {
    strike(KILL_BODIES.pop.voice, S, out, t)
    run(S, out, 'glock', t + 0.04, 0.045, 0.08, b, [0, 2, 4, 7, 9], 1, 1)
    playInstrument(S, out, 'bell', t + 0.27, 0.3, keyNote(b.key, 7, 1), 0.8)
  } },
  // The boss in the world's band: its arrival, a hit, its defeat.
  { id: 'bossArrival', lengthS: fixed(3.2), when: (b) => b.boss, render: cue('arrival') },
  { id: 'bossHit', lengthS: fixed(0.4), when: (b) => b.boss, render: cue('hit') },
  { id: 'bossDefeat', lengthS: fixed(3.2), when: (b) => b.boss, render: cue('defeat') },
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
  // Results stars on the third, fifth and octave, in the world's voice.
  ...[2, 4, 7].map((deg, i): Recipe => ({ id: `star${i + 1}` as ArcadeSoundId, lengthS: fixed(1.6), render(S, out, t, b) {
    cues(b).star(bandFor(S, out, t, b), deg, i)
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
    strike([
      tone('sine', 1250 * f, 0.0005, 0.02, 0.5),
      tone('sine', 1980 * f, 0.0005, 0.012, 0.35),
      tone('sine', 3150 * f, 0.0005, 0.007, 0.25),
      tone('triangle', 180, 0.001, 0.03, 0.6),
      hiss('bandpass', 2500, 1.2, 0.0005, 0.008, 0.6),
    ], S, out, t)
  } },
  // A junction's switch (#702): the points thrown, a low iron clunk and the latch's clack after it.
  { id: 'trackSwitch', lengthS: fixed(0.5), render(S, out, t) {
    hitDrum(S, out, 'kick', t, 0.7)
    strike([
      tone('triangle', 95, 0.002, 0.09, 0.7),
      tone('sine', 610, 0.001, 0.035, 0.35),
      hiss('bandpass', 900, 1.5, 0.001, 0.03, 0.5),
      tone('sine', 1450, 0.0005, 0.015, 0.35, 0, 0, 0.09),
      hiss('bandpass', 3000, 1.2, 0.0005, 0.01, 0.45, 0.09),
    ], S, out, t)
  } },
  // Ring the Bell (#1368): the striker's mallet on its pad, a hollow wooden thunk (pitched up the scale as it plays).
  { id: 'strikerThunk', lengthS: fixed(0.3), when: (b) => b.fireworks, render(S, out, t) {
    strike([
      tone('triangle', 150, 0.001, 0.06, 0.8),
      tone('sine', 420, 0.001, 0.03, 0.35),
      hiss('bandpass', 700, 1.4, 0.0005, 0.02, 0.6),
    ], S, out, t)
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
  // The tow (#1891), in the Golden Blimp's fairground metal: the Theme Park's (its world's tow, the blimp's or its carrier's);
  // the catch and the set-down are drawn in its world's chunk (`themePark/sounds.ts`).
  // The car hanging on the line: two stick-slip creaks of the hook in its eye (a slow pulse train through a narrow band,
  // its pulses speeding or slowing as the load shifts) over the cable's low strain. Folded into a loop the tow holds.
  { id: 'towStrain', lengthS: fixed(3), loopS: fixed(2.4), when: onTow, render(S, out, t) {
    pour(S, out, t, t + 2.4, { type: 'bandpass', fromHz: 120, toHz: 150, q: 1.2, peak: 0.35, rise: 0.25, fadeTau: 0.08 })
    for (const [at, len, from, to, bandHz, peak] of [[0.15, 0.6, 38, 52, 640, 1], [1.35, 0.45, 47, 40, 900, 0.7]] as const) {
      saw(S, out, t + at, len, from, to, [[0.3, peak], [0.8, peak * 0.6], [1, 0]], [[bandHz, 5], [bandHz * 2.1, 7]])
    }
  } },
  // The gondola's hatch: the prize wheel's ratchet as its doors swing, then the stall's bell on the fifth with a glint on
  // the sixth over it (variant 0, open); shut, three clicks and the latch's thunk (variant 1).
  { id: 'towHatch', variants: 2, lengthS: fixed(0.8), when: onTow, render(S, out, t, b, v) {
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
  // The hook let go: its latch clicks, its spring sproings up, and the line whips up and away.
  { id: 'towRelease', lengthS: fixed(0.8), when: onTow, render(S, out, t) {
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
    saw(S, out, t + 0.05, 1.4, 34, 22, [[0.18, 0.5], [1, 0]], [[420, 4]])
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
  // Last of the shared ones: the bake draws its noise in order, so a recipe put in earlier re-rolls every sound after it.
  // The world's prize gun (#2426), under its transient as the pickup guns are.
  { id: 'fire.prize', lengthS: fixed(0.16), when: inLevel, render(S, out, t, b) {
    strike([...gunOf(b).click, ...gunOf(b).prize], S, out, t)
  } },
  // Its ring taken: you won the prize. The world's pickup run, then its results stars on the fifth and the octave.
  { id: 'prize', lengthS: fixed(2), when: inLevel, render(S, out, t, b) {
    const c = cues(b)
    c.pickup(bandFor(S, out, t, b), b)
    c.star(bandFor(S, out, t + 0.3, b), 4, 0)
    c.star(bandFor(S, out, t + 0.48, b), 7, 2)
  } },
  ...AMBIENCE_RECIPES,
]
