/** Sound design data for the arcade SFX (`audio/arcade/`); no Web Audio, so it stays unit-testable. */
import type { BiomeType } from '@/types/level'
import { comboTierIndex } from '@/combat/comboTiers'
import type { SharedGunId } from '@/combat/weapons/weaponTypes'

/** What a kill sounds like, by death style (`effects/deathStyles.ts`): a bright pop, wing flutter, a low crunch, a wash, a hiss, a chalk puff, a toy squeak, a bug's snap, a sign's glass shatter, a thundercloud's electric crackle. */
export const KILL_SOUNDS = ['pop', 'flutter', 'crunch', 'splash', 'hiss', 'chalk', 'squeak', 'snap', 'shatter', 'zap'] as const
export type KillSound = (typeof KILL_SOUNDS)[number]

/**
 * Ride wind: band-passed white noise that opens and brightens with the share of top speed, on a speed^1.5 curve (#697):
 * a breath at the crawl (~0.014 at a fifth of top speed), a roar at the top (0.16).
 */
export const WIND = {
  q: 0.5,
  minHz: 160,
  spanHz: 2600,
  maxGain: 0.16,
  /** setTargetAtTime constant: ~95% of the way in 0.1 s. */
  smoothS: 0.1 / 3,
  /** Re-aim only after the speed moves this much, at most this often: one automation event per frame would pile up. */
  minStep: 0.02,
  minIntervalS: 0.1,
} as const

export const windHz = (speed: number) => WIND.minHz + speed * WIND.spanHz
export const windGain = (speed: number) => speed * Math.sqrt(speed) * WIND.maxGain

/** Rail rumble (#697): the wind's noise band-passed low, kept off the sub below 30 Hz; 0 stops it. */
export const RUMBLE = { minHz: 90, spanHz: 150, q: 1.4, floorGain: 0.1, maxGain: 0.35 } as const
export const rumbleHz = (speed: number) => RUMBLE.minHz + speed * RUMBLE.spanHz
export const rumbleGain = (speed: number) => (speed > 0 ? RUMBLE.floorGain + speed * (RUMBLE.maxGain - RUMBLE.floorGain) : 0)

/**
 * Level 6's sprinklers (#1475): the wind's noise band-passed high into a hiss, its gain the rain's share (0–1,
 * `fireAlarm.hot.ts`), re-aimed by the wind's throttle (`windUpdateDue`). Under the wind at the ride's median speed.
 */
export const RAIN = { hz: 5200, q: 0.45, maxGain: 0.07, smoothS: 0.15 } as const

/** Chain lift (#697): a clank per chain dog every `periodS` of game time, scheduled `leadS` ahead on the audio clock. */
export const CHAIN = { periodS: 0.15, leadS: 0.05 } as const

/** The next clank's audio time from the last one's, or now when it has fallen behind (the chain just started, a hitch); `rate` > 0. */
export function nextClankAt(last: number, now: number, rate: number): number {
  const next = last + CHAIN.periodS / rate
  return next < now ? now : next
}

/** The biomes whose graph builds the Maelstrom's roar (#1564): level 3's whirlpool. */
export const ROAR_BIOMES: readonly BiomeType[] = ['ocean']

/**
 * The Maelstrom's roar (#1564): a churning bed of brown noise at the eye. Its level (0–1) is how far the funnel is
 * open times how near the rider is (`farFloor` of it from `farM` out, all of it inside `nearM`), and falls to
 * `settled` of that once the Kraken has risen and the eye has filled round it, so it sits under the fight. The body
 * is low-passed from `bodyMinHz` (a far, shut roar) up to `bodyMinHz + bodySpanHz` (full and near), with `washShare`
 * of the same noise band-passed at `washHz`: the water's churn a phone speaker can still carry. A slow `churnHz`
 * swell (±`churnDepth`) and a slower `swirlHz` sweep of the body (±`swirlDepthHz`) keep the loop from reading as one.
 */
export const ROAR = {
  nearM: 200,
  farM: 800,
  farFloor: 0.3,
  settled: 0.5,
  maxGain: 0.17,
  /** High-pass under the body: nothing below 30 Hz (the mix target). */
  floorHz: 45,
  bodyMinHz: 110,
  bodySpanHz: 190,
  washHz: 520,
  washQ: 0.9,
  washShare: 0.25,
  churnHz: 0.23,
  churnDepth: 0.3,
  swirlHz: 0.07,
  swirlDepthHz: 30,
  /** Each kill dips the roar to `gain` (setTargetAtTime constants, s), holds it `holdS`, then lets it back: the kill reads over the eye. */
  killDuck: { gain: 0.4, attackS: 0.01, holdS: 0.4, releaseS: 0.3 },
  /** Pan at most this far from the eye's side: a roar that size is never a point. */
  panWidth: 0.5,
  smoothS: 0.3 / 3,
  minStep: 0.02,
  minIntervalS: 0.1,
} as const

/** The roar's level from the funnel's open share, its fill after the Kraken's rise (0–1) and the rider's distance (m) to the eye. */
export function roarLevel(open: number, fill: number, distance: number): number {
  if (!(open > 0)) return 0
  const u = Math.min(1, Math.max(0, (ROAR.farM - distance) / (ROAR.farM - ROAR.nearM)))
  const near = ROAR.farFloor + (1 - ROAR.farFloor) * u * u * (3 - 2 * u)
  return Math.min(1, open) * near * (1 + (ROAR.settled - 1) * Math.min(1, Math.max(0, fill)))
}

/** On a level^1.5 curve like the wind: a far, half-open funnel is a murmur, a near one fills the low end. */
export const roarGain = (level: number) => level * Math.sqrt(level) * ROAR.maxGain
export const roarHz = (level: number) => ROAR.bodyMinHz + level * ROAR.bodySpanHz

/** The roar's last aim: its level, pan and when (audio-clock seconds). */
export interface RoarAim {
  level: number
  pan: number
  at: number
}

/** Whether to re-aim the roar now; records it in `last` when so. Like `windUpdateDue`: a stop (level 0) is never held back, and a silent roar is never re-aimed. */
export function roarUpdateDue(level: number, pan: number, now: number, last: RoarAim): boolean {
  if (level === 0 && last.level === 0) return false
  const moved = Math.max(Math.abs(level - last.level), Math.abs(pan - last.pan))
  if (moved === 0) return false
  if (level !== 0 && (moved < ROAR.minStep || now - last.at < ROAR.minIntervalS)) return false
  last.level = level
  last.pan = pan
  last.at = now
  return true
}

/** The last speed the wind was aimed at, and when (audio-clock seconds). */
export interface WindRamp {
  speed: number
  at: number
}

/** Whether to re-aim the wind now; records it in `last` when so. A stop (speed 0) skips the step and the interval: it may be the last call. */
export function windUpdateDue(speed: number, now: number, last: WindRamp): boolean {
  const moved = Math.abs(speed - last.speed)
  if (moved === 0) return false
  if (speed !== 0 && (moved < WIND.minStep || now - last.at < WIND.minIntervalS)) return false
  last.speed = speed
  last.at = now
  return true
}

/** Biomes whose banks bake the firework whistle and pop: the theme park's combo-streak fireworks (#182), the volcano's lava bombs (#1377). */
export const FIREWORK_BIOMES: readonly BiomeType[] = ['themePark', 'volcanic']

/** Firework whistle (#182): noise through a rising narrow band-pass, as long as the rocket's flight. */
export const FIREWORK_SFX = {
  whistle: { startHz: 900, endHz: 3400, q: 14, minS: 0.4, maxS: 3 },
} as const

/** Whistle length for a flight of `flightS` game seconds at `timeScale` (slow-mo stretches it). */
export function fireworkWhistleS(flightS: number, timeScale: number): number {
  const { minS, maxS } = FIREWORK_SFX.whistle
  const s = timeScale > 0 ? flightS / timeScale : maxS
  return Math.min(Math.max(s, minS), maxS)
}

/**
 * Tonic as a MIDI note (C4 = 60). The keyed arcade SFX bake at this exact pitch (`keyNote`), and the kill trim follows
 * it, so a key from F# up can sit below C4 (B3 = 59) to keep its SFX, and its kills' level, next to C's.
 */
export interface MusicKey {
  tonic: number
  minor: boolean
}

/** The keys `audio/scores/*.scrim` are written in, pinned by `scores.test.ts`. */

export const SCORE_KEYS: Record<string, MusicKey> = {
  title: { tonic: 69, minor: true }, // A minor
  level1: { tonic: 65, minor: false }, // F major
  level2: { tonic: 65, minor: true }, // F minor
  level3: { tonic: 57, minor: true }, // A minor (dorian), A3: below C4 to keep its SFX and kills next to C's (#1438)
  level4: { tonic: 62, minor: true }, // D minor
  level5: { tonic: 60, minor: true }, // C minor
  level6: { tonic: 64, minor: true }, // E minor
  level7: { tonic: 67, minor: true }, // G minor
  level8: { tonic: 66, minor: true }, // F sharp minor
  level9: { tonic: 57, minor: false }, // A major (the storm turns to A minor), A3: kept low so its kills bake above the music (#1177, #1229)
  level10: { tonic: 61, minor: true }, // C sharp minor
  'results-win': { tonic: 60, minor: false }, // C major
  'results-lose': { tonic: 60, minor: false }, // C major
  // A theme option (`?theme=`, scores/themes/) gets a row too: `'<slot>.<name>': key`
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11]
const MINOR = [0, 2, 3, 5, 7, 8, 10]

/** Scale degree 0 is the tonic, 7 the octave above; negative goes down. */
export function keyNote(key: MusicKey, degree: number, octave = 0): number {
  const scale = key.minor ? MINOR : MAJOR
  const oct = Math.floor(degree / 7)
  return key.tonic + scale[degree - oct * 7] + 12 * (oct + octave)
}

export type ArcadeSoundId =
  | 'fire'
  | `fire.${SharedGunId | 'prize'}`
  | 'pickup'
  | 'prize'
  | 'hit'
  | 'miss'
  | `kill.${KillSound}`
  | 'kill.thump'
  | 'kill.ring'
  | 'kill.payout'
  | 'comboBreak'
  | 'penalty'
  | 'frenzy'
  | 'frenzyLift'
  | 'waveTell'
  | 'showstopperLoad'
  | 'showstopper'
  | 'showstopperSting'
  | 'goldenBalloon'
  | 'bossArrival'
  | 'bossHit'
  | 'bossDefeat'
  | 'fireworkWhistle'
  | 'fireworkPop'
  | 'shutter'
  | 'star1'
  | 'star2'
  | 'star3'
  | 'uiSelect'
  | 'uiBack'
  | 'uiLaunch'
  | 'uiWhoosh'
  | 'rideLaunch'
  | 'rideChain'
  | 'trackSwitch'
  | 'duneSlip'
  | 'strikerThunk'
  | 'bellClang'
  | 'whaleSong'
  | 'whaleRam'
  | 'ropeBite'
  | 'cheer'
  | 'fireBell'
  | 'barkerBell'
  | 'templeHorn'
  | 'cloudTear'
  | 'echoPing'
  | 'shiftBell'
  | 'stampPound'
  | 'geodeHum'
  | 'geodeSing'
  | 'canarySong'
  | 'iceBreak'
  | 'rogueWave'
  | 'overflowRumble'
  | 'jellyCharge'
  | 'jellyPop'
  | 'towGrapple'
  | 'towStrain'
  | 'towHatch'
  | 'towSetDown'
  | 'towRelease'
  | 'blimpCrash'
  | 'countReady'
  | 'countGo'
  | 'ambience'
  | 'ambience.detail'

export interface ArcadeSound {
  /** Voice priority: a full pool steals the lowest priority (then the oldest); never a higher one. */
  prio: number
  /** Peak level, dB (every bake is normalised to 0 dBFS). */
  db: number
  /** Send to the level's convolver, 0–1. Guns stay dry: their tail has to be gone in 150 ms. */
  send: number
  /** `ui`: the menu and countdown voices, past the pause gate (the resume Ready / GO plays while paused); default the gated SFX bus. */
  bus?: 'ui'
}

/** `miss` is under everything: a full pool drops a miss first, and a miss takes no voice but another miss's. */
export const PRIO = { miss: -1, ambient: 0, fire: 1, hit: 2, kill: 3, cue: 4, ui: 5, event: 6 } as const

export const ARCADE_SOUNDS: Record<ArcadeSoundId, ArcadeSound> = {
  fire: { prio: PRIO.fire, db: -13, send: 0 },
  'fire.spread': { prio: PRIO.fire, db: -12, send: 0 },
  'fire.rapid': { prio: PRIO.fire, db: -17, send: 0 },
  'fire.piercing': { prio: PRIO.fire, db: -12, send: 0 },
  'fire.prize': { prio: PRIO.fire, db: -12, send: 0 },
  pickup: { prio: PRIO.event, db: -9, send: 0.3 },
  prize: { prio: PRIO.event, db: -7, send: 0.3 },
  hit: { prio: PRIO.hit, db: -15, send: 0.05 },
  // The world's ground where a shot lands (#2657), each drawn in its `biomes/<world>/sounds.ts`: well under its hit.
  miss: { prio: PRIO.miss, db: -27, send: 0.05 },
  'kill.pop': { prio: PRIO.kill, db: -3, send: 0.12 },
  'kill.flutter': { prio: PRIO.kill, db: -3, send: 0.12 },
  'kill.crunch': { prio: PRIO.kill, db: -3, send: 0.1 },
  'kill.splash': { prio: PRIO.kill, db: -3, send: 0.15 },
  'kill.hiss': { prio: PRIO.kill, db: -4, send: 0.12 },
  'kill.chalk': { prio: PRIO.kill, db: -4, send: 0.12 },
  'kill.squeak': { prio: PRIO.kill, db: -5, send: 0.1 },
  'kill.snap': { prio: PRIO.kill, db: -5, send: 0.1 },
  'kill.shatter': { prio: PRIO.kill, db: -5, send: 0.12 },
  'kill.zap': { prio: PRIO.kill, db: -5, send: 0.15 },
  'kill.thump': { prio: PRIO.kill, db: -6, send: 0.05 },
  'kill.ring': { prio: PRIO.kill, db: -16, send: 0.2 },
  'kill.payout': { prio: PRIO.kill, db: -15, send: 0.2 },
  comboBreak: { prio: PRIO.cue, db: -13, send: 0.2 },
  penalty: { prio: PRIO.event, db: -9, send: 0.1 },
  frenzy: { prio: PRIO.event, db: -6.5, send: 0.3 },
  frenzyLift: { prio: PRIO.event, db: -21, send: 0.1 },
  waveTell: { prio: PRIO.event, db: -8, send: 0.25 },
  // The Showstopper (#2367): the shell loaded, the blast over every kill, the world's band answering it.
  showstopperLoad: { prio: PRIO.event, db: -9, send: 0.15 },
  showstopper: { prio: PRIO.event, db: 0, send: 0.3 },
  showstopperSting: { prio: PRIO.event, db: -6, send: 0.3 },
  goldenBalloon: { prio: PRIO.event, db: -6, send: 0.3 },
  // Placed at the boss (#802): 3 dB under their unplaced level, which `panGain` gives back at the centre.
  bossArrival: { prio: PRIO.event, db: -9, send: 0.35 },
  bossHit: { prio: PRIO.cue, db: -11, send: 0.1 },
  bossDefeat: { prio: PRIO.event, db: -12.5, send: 0.35 },
  fireworkWhistle: { prio: PRIO.hit, db: -22, send: 0.3 },
  fireworkPop: { prio: PRIO.cue, db: -12, send: 0.35 },
  shutter: { prio: PRIO.event, db: -10, send: 0.1 },
  star1: { prio: PRIO.event, db: -12, send: 0.35 },
  star2: { prio: PRIO.event, db: -11, send: 0.35 },
  star3: { prio: PRIO.event, db: -10, send: 0.35 },
  uiSelect: { prio: PRIO.ui, db: -18, send: 0.1, bus: 'ui' },
  uiBack: { prio: PRIO.ui, db: -18, send: 0.1, bus: 'ui' },
  uiLaunch: { prio: PRIO.ui, db: -13, send: 0.2, bus: 'ui' },
  uiWhoosh: { prio: PRIO.ui, db: -16, send: 0.2, bus: 'ui' },
  rideLaunch: { prio: PRIO.cue, db: -8, send: 0.25 },
  // Below the guns: a full pool drops a clank rather than cut a gunshot.
  rideChain: { prio: PRIO.ambient, db: -11, send: 0.08 },
  trackSwitch: { prio: PRIO.cue, db: -9, send: 0.2 },
  // A one-off 3 s event far off at the dune: never stolen by the gunfire around it.
  duneSlip: { prio: PRIO.event, db: -5, send: 0.3 },
  // Ring the Bell (#1368): under a hit, since one lands with every thunk; the clang is the moment.
  strikerThunk: { prio: PRIO.hit, db: -14, send: 0.15 },
  bellClang: { prio: PRIO.event, db: -8, send: 0.35 },
  // Free the Whale (#1380): wet and distant, the sea's room.
  whaleSong: { prio: PRIO.event, db: -9, send: 0.5 },
  whaleRam: { prio: PRIO.event, db: -8, send: 0.4 },
  // The catch (#1393): the rope's bite dry and close, the hall's cheer in its room.
  ropeBite: { prio: PRIO.event, db: -9, send: 0.15 },
  cheer: { prio: PRIO.cue, db: -12, send: 0.45 },
  // The fire alarm (#1475): the building's bell, under the music and the guns, in the hall's room.
  fireBell: { prio: PRIO.cue, db: -15, send: 0.4 },
  barkerBell: { prio: PRIO.cue, db: -12, send: 0.3 },
  // The Bloom (#1418): a moment over the valleys, wet, as the boss's arrival is.
  templeHorn: { prio: PRIO.event, db: -10, send: 0.45 },
  // The clouds part (#1400): a world event under the guns, wide in the room.
  cloudTear: { prio: PRIO.cue, db: -10, send: 0.4 },
  // Echo (#1410): under a hit, as it comes with a shot; the wet send is the dark answering.
  echoPing: { prio: PRIO.hit, db: -17, send: 0.45 },
  // The Ghost Shift (#1411): the bell far down the shaft, wet; the stamp a dull thud under the guns, on the downbeat.
  shiftBell: { prio: PRIO.event, db: -9, send: 0.6 },
  stampPound: { prio: PRIO.ambient, db: -19, send: 0.35 },
  // The Singing Geode (#1413): its hum swells under the guns as the car nears; its note is the cavern's event, wet with the dark.
  geodeHum: { prio: PRIO.ambient, db: -16, send: 0.5 },
  geodeSing: { prio: PRIO.event, db: -7, send: 0.6 },
  canarySong: { prio: PRIO.event, db: -12, send: 0.6 },
  iceBreak: { prio: PRIO.event, db: -8, send: 0.35 },
  rogueWave: { prio: PRIO.cue, db: -10, send: 0.3 },
  overflowRumble: { prio: PRIO.cue, db: -9, send: 0.25 },
  jellyCharge: { prio: PRIO.cue, db: -13, send: 0.3 },
  jellyPop: { prio: PRIO.cue, db: -11, send: 0.35 },
  // The tow (#1891): the catch and the hand-off at the car, close and fairly dry; the cable's strain a loop on a voice of
  // its own, under the guns; the hatch under a boss hit (it opens and shuts on a beat all fight); the crash far off, wet.
  // All of it sits under the kills: in the level 1 boss mix a kill beside a tow sound still clears the music by 6 dB (#1962).
  towGrapple: { prio: PRIO.event, db: -14, send: 0.15 },
  towStrain: { prio: PRIO.event, db: -28, send: 0.1 },
  towHatch: { prio: PRIO.cue, db: -21, send: 0.25 },
  towSetDown: { prio: PRIO.event, db: -17, send: 0.15 },
  towRelease: { prio: PRIO.cue, db: -15, send: 0.2 },
  blimpCrash: { prio: PRIO.event, db: -22, send: 0.4 },
  countReady: { prio: PRIO.ui, db: -14, send: 0.15, bus: 'ui' },
  countGo: { prio: PRIO.ui, db: -11, send: 0.2, bus: 'ui' },
  // The world's ambience (#1446): the bed on two voices of its own, the details at the bottom of the pool with the
  // chain clank. Each biome trims both (`WorldAmbience.spec`, `biomes/<biome>/ambience.ts`).
  ambience: { prio: PRIO.ambient, db: -27, send: 0.15 },
  'ambience.detail': { prio: PRIO.ambient, db: -20, send: 0.3 },
}

/** Voices playing at once; the e2e `audioBurst(64, 32)` must never take more. */
export const VOICE_BUDGET = 24

/**
 * Every kill and boss hit within `foldS` of a Showstopper is part of it (a kill sounds after its 80 ms pop, longer in slow-mo):
 * `kills` of them crackle `stepS` apart, `db` down, and the rest are the blast. The world's band answers `answerS` later at the soonest.
 */
export const BLAST = { foldS: 0.35, kills: 4, stepS: 0.075, db: -12, answerS: 0.25 } as const

/** When a blast's `n`th impact sounds, `last` the one before it (the blast at first); -1 for one the blast swallows. */
export const blastImpactAt = (n: number, last: number, now: number) => (n < BLAST.kills ? Math.max(now, last + BLAST.stepS) : -1)

/** A shot that misses (#2657): one sounds at most every `gapS`, so a spread's pellets are one and never more than two overlap, however fast the gun. */
export const MISS = { gapS: 0.09, lengthS: 0.16 } as const

export const STEAL_FADE_S = 0.004
export const AUTO_FIRE_DB = -4

export interface VoiceState {
  prio: number
  startedAt: number
  /** Audio time the voice is silent; Infinity for a loop. */
  endsAt: number
}

/** A free voice, else the lowest-priority (then oldest) one at or below `prio`; -1 drops the sound. */
export function pickVoice(voices: readonly VoiceState[], prio: number, now: number): number {
  let best = -1
  for (let i = 0; i < voices.length; i++) {
    const v = voices[i]
    if (v.endsAt <= now) return i
    if (v.prio > prio) continue
    if (best < 0 || v.prio < voices[best].prio || (v.prio === voices[best].prio && v.startedAt < voices[best].startedAt)) best = i
  }
  return best
}

/**
 * A kill's tier layers are baked in the score's key, so a higher tonic pitches them up into the band K-weighting hears
 * more (#1152): the same peak reads louder, and a busy combat mix in G went over the short-term ceiling. Each semitone
 * the tonic is baked above C4 takes this much off the kill (its body and tier layers), dB; one below gives it back.
 * The bake's own pitch, not its pitch class (#1161): B3 sits a semitone under C4, B4 eleven over.
 */
export const KILL_KEY_TRIM_DB_PER_SEMITONE = -0.3

export function killKeyTrimDb(key: MusicKey): number {
  return (key.tonic - 60) * KILL_KEY_TRIM_DB_PER_SEMITONE
}

/** Steps with the combo tier (`combat/comboTiers.ts`), like every combo feedback. */
export function killRate(combo: number): number {
  return 1 + comboTierIndex(combo) * 0.1
}

export function hitRate(combo: number): number {
  return Math.pow(2, (2 * comboTierIndex(combo)) / 12)
}

/** The High Striker's thunk (#1368) rises with its puck: `puck` 0 (rest) to 1 (the bell) plays it up to an octave higher. */
export function strikerRate(puck: number): number {
  return Math.pow(2, Math.min(Math.max(puck, 0), 1))
}

export function bossHitRate(hpFraction: number): number {
  return Math.pow(2, (7 * (1 - Math.min(Math.max(hpFraction, 0), 1))) / 12)
}

/** A sound's reverb send (`ARCADE_SOUNDS` `send`) at a placement's `wet`; never past unity. */
export function placedSend(send: number, wet: number): number {
  return Math.min(1, send * wet)
}

/** Keeps a placed sound's louder channel at its level wherever it pans: equal power leaves a kill at the crosshair 3 dB down. */
export function panGain(pan: number): number {
  const a = ((Math.min(Math.max(pan, -1), 1) + 1) * Math.PI) / 4
  return 1 / Math.max(Math.cos(a), Math.sin(a))
}

/** The first beat at or after `now + leadS`, and its place in the bar. */
export function nextBeat(now: number, origin: number, beatS: number, beats: number, leadS: number, out: { t: number; beatInBar: number }) {
  const k = Math.max(0, Math.ceil((now + leadS - origin) / beatS - 1e-6))
  out.t = origin + k * beatS
  out.beatInBar = k % beats
  return out
}

/**
 * A biome's room, the convolver on the SFX send (`roomImpulse`): `seconds` of diffuse tail on a `decayPow` curve,
 * starting `preDelayMs` after the dry sound; `early` reflections inside that gap, and an optional `slap`, one
 * discrete echo off a big surface. `early` and `slap.share` are energy against the tail's (1 = as much as the whole
 * tail). `toneHz` low-passes the return, `level` is its gain.
 */
export interface BiomeReverb {
  seconds: number
  decayPow: number
  toneHz: number
  level: number
  preDelayMs: number
  early: number
  slap: { ms: number; share: number } | null
}

export const BIOME_REVERB: Record<BiomeType, BiomeReverb> = {
  // A fairground among stalls: a short, close room.
  themePark: { seconds: 1.4, decayPow: 3.2, toneHz: 7000, level: 0.8, preDelayMs: 12, early: 0.12, slap: null },
  // Open sand: little diffuse air, one slapback off the dunes.
  desert: { seconds: 1.8, decayPow: 4.5, toneHz: 4500, level: 0.7, preDelayMs: 20, early: 0.03, slap: { ms: 115, share: 0.6 } },
  // Open sea: nothing near to reflect, all air.
  ocean: { seconds: 2.4, decayPow: 3, toneHz: 6000, level: 0.9, preDelayMs: 25, early: 0.01, slap: null },
  // Snowfields soak up the early sound; a faint return off the ice cliffs.
  arctic: { seconds: 3, decayPow: 2.6, toneHz: 9000, level: 0.9, preDelayMs: 18, early: 0.04, slap: { ms: 190, share: 0.15 } },
  // A cavern: far walls, a long gap before the tail.
  volcanic: { seconds: 2, decayPow: 3.4, toneHz: 2600, level: 0.85, preDelayMs: 75, early: 0.15, slap: null },
  // A big hard-walled hall: dense early reflections.
  gym: { seconds: 2.6, decayPow: 2.8, toneHz: 5000, level: 0.9, preDelayMs: 30, early: 0.4, slap: null },
  city: { seconds: 1.6, decayPow: 3.2, toneHz: 7000, level: 0.8, preDelayMs: 16, early: 0.08, slap: null },
  jungle: { seconds: 1.1, decayPow: 3.6, toneHz: 4200, level: 0.6, preDelayMs: 10, early: 0.12, slap: null }, // leaves soak it up: short and dark
  sky: { seconds: 2.2, decayPow: 3.8, toneHz: 8000, level: 0.55, preDelayMs: 40, early: 0.02, slap: null }, // open air over the clouds: little near to reflect, a long thin tail
  mine: { seconds: 2.6, decayPow: 2.8, toneHz: 5000, level: 0.9, preDelayMs: 28, early: 0.3, slap: null },
}

/** Where the early reflections land, as a share of the pre-delay gap, and their relative amplitudes. */
const EARLY_TAPS = [[0.15, 0.6], [0.3, 0.4], [0.5, 0.32], [0.7, 0.22], [0.9, 0.15]] as const
const EARLY_MIN_MS = 4
/** The right channel's reflections land this much later: the room is wide. */
const STEREO_SKEW_MS = 2.3

export function roomLength(room: BiomeReverb, sampleRate: number): number {
  return Math.floor(sampleRate * (room.preDelayMs / 1000 + room.seconds))
}

/**
 * A room's stereo impulse response (`rng` in [0, 1)): darkening filtered noise from the pre-delay on, the early taps and
 * the slap scaled to their share of each channel's tail energy. Built once per room, never per frame.
 */
export function roomImpulse(room: BiomeReverb, sampleRate: number, rng: () => number): Float32Array<ArrayBuffer>[] {
  const len = roomLength(room, sampleRate)
  const pre = Math.floor((sampleRate * room.preDelayMs) / 1000)
  const tapEnergy = EARLY_TAPS.reduce((sum, [, a]) => sum + a * a, 0)
  const out = [new Float32Array(len), new Float32Array(len)]
  for (let ch = 0; ch < 2; ch++) {
    const y = out[ch]
    let lp = 0
    let tail = 0
    for (let i = pre; i < len; i++) {
      const x = (i - pre) / (len - pre)
      lp += (0.9 - 0.75 * x) * (rng() * 2 - 1 - lp) // darker as it decays
      y[i] = lp * Math.pow(1 - x, room.decayPow)
      tail += y[i] * y[i]
    }
    const skewMs = ch * STEREO_SKEW_MS
    const earlyScale = Math.sqrt((room.early * tail) / tapEnergy)
    for (const [at, a] of EARLY_TAPS) {
      const ms = EARLY_MIN_MS + at * Math.max(room.preDelayMs - EARLY_MIN_MS, 0) + skewMs
      y[Math.floor((sampleRate * ms) / 1000)] += earlyScale * a * (rng() < 0.5 ? -1 : 1)
    }
    if (room.slap) {
      const k = Math.floor((sampleRate * (room.slap.ms + skewMs)) / 1000)
      if (k < len) y[k] += Math.sqrt(room.slap.share * tail)
    }
  }
  return out
}

/** Whistle bakes (s); a launch plays the nearest, rate-matched to its flight. */
export const WHISTLE_LENGTHS_S = [0.6, 1.2, 2.4] as const
