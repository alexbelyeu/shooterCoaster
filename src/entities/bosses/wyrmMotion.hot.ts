import type { EchoPing } from '@/combat/echo'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { FrameRule } from './bossAim.hot'
import type { FlatDir, LeadTiming } from './bossAim.hot'
import { clamp01, smooth } from './bossCycle.hot'
import type { Point3 } from '@/utils/vec3'

/** Its tell's `WaveRelease` event (#2290); `configs/level10.ts` (startup JS) names it as a string, pinned by its test. */
export const COLONY_FLEES = 'wyrm:stirs'
/**
 * The roost he breaks through pours out round him (#2563): off his back as its first crystal breaks, and as he plunges for the
 * Coil. A bat takes 1.2-1.8 s to fly in, so each pour fills the spell after the one it leaves on.
 */
export const ROOST_POURS = { cracks: 'wyrm:cracks', plunges: 'wyrm:plunges' } as const

/** The Mine Wyrm (#1337), blind: its head holds `ahead` of the rider, framed by `frameAnchor`, its body arcing back into the rock. */
export const WYRM = {
  ahead: 900,
  sway: 170,
  swayRate: 0.45,
  above: 110,
  minClearance: 160,
  maxLookSlope: 0.3,
  tailAhead: 450,
  tailSide: 650,
  tailUnder: 260,
  segments: 13,
  segment: 150,
  followTau: 0.18,
} as const satisfies FrameRule & Record<string, number>
/** How it stands in the rider's view (`frameAnchor`): passed whole, `WYRM` would ship as an object (#3328). */
export const WYRM_STAND = { above: WYRM.above, minClearance: WYRM.minClearance, maxLookSlope: WYRM.maxLookSlope }

/** The level-1 Blimp's helix heading (`GoldenBlimp.tsx`): it holds where the rider looks through the mine's helix too. */
export const WYRM_HEADING: LeadTiming = { rateTau: 0.6, headingTau: 0.4, lead: 0.4 }

/**
 * It bursts out of the rock over `riseS`, from `depth` under where it holds; its back crystals open `openS` in, once they
 * are out of the rock (#2074: open from the start of a 1.6 s rise, they were hidden in it for 1.3 s; #2854: a rise of 0.8 s kept him out of sight for 0.9 s).
 */
export const WYRM_RISE = { riseS: 0.45, depth: 500, openS: 0.25 } as const

/** One hunt's stages in seconds: wait, rear and turn to the sound, strike, hold the bite, draw back, dive with its crystals shut. */
export const WYRM_HUNT = { first: 0.8, idleS: 1.2, tellS: 0.9, lungeS: 0.45, holdS: 0.4, backS: 0.75, diveS: 1.0, sink: 520, rear: 160 } as const
const STAGES = [WYRM_HUNT.idleS, WYRM_HUNT.tellS, WYRM_HUNT.lungeS, WYRM_HUNT.holdS, WYRM_HUNT.backS, WYRM_HUNT.diveS] as const
export const HUNT_PERIOD = STAGES.reduce((a, b) => a + b, 0)

export const Stage = { Idle: 0, Tell: 1, Lunge: 2, Hold: 3, Back: 4, Dive: 5 } as const
export type Stage = (typeof Stage)[keyof typeof Stage]

/** Where in a hunt it is: the stage, how far through it (0..1) and which hunt, counting from 0 (-1 before the first). */
export interface HuntState {
  stage: Stage
  k: number
  cycle: number
}

export function huntAt(out: HuntState, age: number): HuntState {
  const t = age - WYRM_HUNT.first
  if (t < 0) {
    out.stage = Stage.Idle
    out.k = 0
    out.cycle = -1
    return out
  }
  out.cycle = Math.floor(t / HUNT_PERIOD)
  let into = t - out.cycle * HUNT_PERIOD
  let s = 0
  while (s < STAGES.length - 1 && into >= STAGES[s]) into -= STAGES[s++]
  out.stage = s as Stage
  out.k = clamp01(into / STAGES[s])
  return out
}

/** How far its head has gone from where it holds to its strike's target, 0..1. */
export function lungeReach(h: HuntState): number {
  if (h.stage === Stage.Lunge) return smooth(h.k)
  if (h.stage === Stage.Hold) return 1
  if (h.stage === Stage.Back) return 1 - smooth(h.k)
  return 0
}

/** How far it has reared back, 0..1: up through the tell, snapping down into the strike. */
export function rearAmount(h: HuntState): number {
  if (h.stage === Stage.Tell) return smooth(h.k)
  if (h.stage === Stage.Lunge) return 1 - smooth(h.k * 2)
  return 0
}

/** How deep in the rock its front half is through a dive, 0..1: down, a beat under, then up. */
export function diveSink(h: HuntState): number {
  return h.stage === Stage.Dive ? Math.sin(Math.PI * h.k) ** 0.6 : 0
}

export function crystalsShut(h: HuntState): boolean {
  return h.stage === Stage.Dive
}

/** The roof shakes rocks loose on the frame a bite lands. */
export function biteBetween(prev: HuntState, now: HuntState): boolean {
  return now.stage === Stage.Hold && (prev.stage !== Stage.Hold || prev.cycle !== now.cycle)
}

/** It latches what it heard on the frame a tell begins. */
export function tellBegan(prev: HuntState, now: HuntState): boolean {
  return now.stage === Stage.Tell && (prev.stage !== Stage.Tell || prev.cycle !== now.cycle)
}

/** Its ear crystals: lit through the tell, and a flash for `flashS` after each echo it hears. */
export const WYRM_EARS = { flashS: 0.35, flash: 0.6 } as const

export function earFlare(h: HuntState, sinceHeard: number): number {
  const tell = h.stage === Stage.Tell ? smooth(h.k * 3) : h.stage === Stage.Lunge ? 1 - h.k : 0
  const heard = sinceHeard >= 0 && sinceHeard < WYRM_EARS.flashS ? WYRM_EARS.flash * (1 - sinceHeard / WYRM_EARS.flashS) : 0
  return Math.max(tell, heard)
}

/** It can't hear echoes off its own head or crystals (`selfRadius`), so a rider shooting only at it brings it to the car. */
export const WYRM_HEAR = { seconds: 3, selfRadius: 300 } as const

function offItself(p: Point3, self: readonly Point3[]): boolean {
  for (const q of self) {
    const dx = p.x - q.x
    const dy = p.y - q.y
    const dz = p.z - q.z
    if (dx * dx + dy * dy + dz * dz < WYRM_HEAR.selfRadius * WYRM_HEAR.selfRadius) return true
  }
  return false
}

/** The newest echo it hears at `now` into `out`; false sends it at the car. A ping after `now` is a previous run's (Retry restarts the clock). */
export function pickLungeTarget(pings: readonly EchoPing[], now: number, self: readonly Point3[], out: Point3): boolean {
  let best: EchoPing | null = null
  for (const p of pings) {
    if (p.serial === 0 || p.at > now || now - p.at > WYRM_HEAR.seconds || offItself(p, self)) continue
    if (!best || p.at > best.at) best = p
  }
  if (!best) return false
  out.x = best.x
  out.y = best.y
  out.z = best.z
  return true
}

/** Clamps a strike into the rider's frame (`bossFramedShare`); the car clamps to `minAhead`, so it bites short of the windscreen. */
export const WYRM_FRAME = { minAhead: 330, maxAhead: 1300, sideShare: 0.55, below: 120, above: 420 } as const

export function clampToFrame(out: Point3, cam: Point3, h: FlatDir): Point3 {
  const dx = out.x - cam.x
  const dz = out.z - cam.z
  const ahead = Math.min(WYRM_FRAME.maxAhead, Math.max(WYRM_FRAME.minAhead, dx * h.x + dz * h.z))
  const reach = WYRM_FRAME.sideShare * ahead
  const side = Math.min(reach, Math.max(-reach, dz * h.x - dx * h.z))
  out.x = cam.x + h.x * ahead - h.z * side
  out.z = cam.z + h.z * ahead + h.x * side
  out.y = Math.min(cam.y + WYRM_FRAME.above, Math.max(cam.y - WYRM_FRAME.below, out.y))
  return out
}

export function swayAt(age: number): number {
  return WYRM.sway * Math.sin(age * WYRM.swayRate * Math.PI * 2 * 0.25)
}

/** Where its tail goes into the rock, from the camera `cam` on heading `h`: ahead and out on `side` (±1), under the floor. */
export function tailAt(out: Point3, cam: Point3, h: FlatDir, side: number, ground: HeightFunction): Point3 {
  const ahead = WYRM.ahead + WYRM.tailAhead
  const across = side * WYRM.tailSide
  out.x = cam.x + h.x * ahead - h.z * across
  out.z = cam.z + h.z * ahead + h.x * across
  out.y = ground(out.x, out.z) - WYRM.tailUnder
  return out
}

/** Its fall: `sinkS` into the rock, a burst down its back or coils every `burstEvery`, the last the fair's confetti (#2121). */
export const WYRM_DEFEAT = { sinkS: 2.4, depth: 1000, burstEvery: 0.4, bursts: 4 } as const

/** How far under its hold the whole front is pushed: rising out of the rock, diving, and sinking away on defeat. */
export function sinkDepth(age: number, h: HuntState, sinceDefeat: number, diving: number): number {
  const rise = WYRM_RISE.depth * (1 - smooth(age / WYRM_RISE.riseS))
  const dive = WYRM_HUNT.sink * Math.max(diveSink(h), diving)
  const fall = sinceDefeat < 0 ? 0 : WYRM_DEFEAT.depth * smooth(sinceDefeat / WYRM_DEFEAT.sinkS)
  return rise + dive + fall
}

/**
 * Once its back crystals are broken it dives (`diveS`), and half way through bursts out as the Coil.
 */
export const WYRM_HEART = { diveS: 1.2 } as const

export function heartDive(sinceHeart: number): number {
  return sinceHeart < 0 || sinceHeart >= WYRM_HEART.diveS ? 0 : Math.sin(Math.PI * (sinceHeart / WYRM_HEART.diveS)) ** 0.6
}

/**
 * The swings of the Coil's first heart: a slow player takes five seconds to break it, and held square on it was one picture (#3097).
 * `across` is in NDC at the heart's depth, `up` in units, `turn` how far across his neck then runs back.
 */
export const HEART_WEAVE = { first: 1.1, moveS: 0.6, every: 1.8, across: 0.36, up: 50, turn: 0.4 } as const

/** Where the first heart is `since` s into its beat: 0 square on, then -1, away from the lunge to come, and 1 by turns. */
export function heartWeave(since: number): number {
  const t = since - HEART_WEAVE.first
  if (t < 0) return 0
  const n = Math.floor(t / HEART_WEAVE.every)
  const to = n % 2 === 0 ? -1 : 1
  const from = n === 0 ? 0 : -to
  return from + (to - from) * smooth((t - n * HEART_WEAVE.every) / HEART_WEAVE.moveS)
}

/** Slow, so the cavern never flashes (#1736). */
const HEART_LIGHT_TAU = 0.25

/** The cavern's light (0..1) `dt` s on from `light`: up while a heart is `bare`, so hunt, heart and lunge aren't one picture (#3148). */
export function heartLight(light: number, bare: boolean, dt: number): number {
  return light + ((bare ? 1 : 0) - light) * (1 - Math.exp(-dt / HEART_LIGHT_TAU))
}

/** Its body's cubic from the tail in the rock (`t` 0) to the head (1), into `out`. */
export function bodyPoint(out: Point3, a: Point3, b: Point3, c: Point3, d: Point3, t: number): void {
  const u = 1 - t
  const w0 = u * u * u
  const w1 = 3 * u * u * t
  const w2 = 3 * u * t * t
  const w3 = t * t * t
  out.x = w0 * a.x + w1 * b.x + w2 * c.x + w3 * d.x
  out.y = w0 * a.y + w1 * b.y + w2 * c.y + w3 * d.y
  out.z = w0 * a.z + w1 * b.z + w2 * c.z + w3 * d.z
}

/**
 * Rearing and striking, it throws its back `across` or `up` over `tau` s, its neck bent `back` behind the head: straight behind
 * it, the head hid a missed crystal from the strike to the end of the dive (#3297). A strike over `wide` across or `high` above the eye leaves no room above.
 */
export const WYRM_ARCH = { across: 450, up: 480, back: 200, tau: 0.15, wide: 150, high: 150 } as const
/** `WYRM_ARCH.back` where it holds. */
const NECK_BACK = 420

/** Which way the back goes: right of the rider's heading (±1) and up (0 or 1). */
export interface ArchWay {
  right: number
  up: number
}

/** A strike at `aim` throws its back to the middle of the view, or from the middle up, or with no room there to its tail's side (`tail`, ±1). */
export function archWay(out: ArchWay, aim: Point3, cam: Point3, h: FlatDir, tail: number): ArchWay {
  const across = (aim.z - cam.z) * h.x - (aim.x - cam.x) * h.z
  const wide = Math.abs(across) > WYRM_ARCH.wide
  out.up = !wide && aim.y - cam.y < WYRM_ARCH.high ? 1 : 0
  out.right = out.up ? 0 : wide ? -Math.sign(across) : tail
  return out
}

export function archAmount(arch: number, h: HuntState, dt: number): number {
  const on = h.stage >= Stage.Tell && h.stage <= Stage.Back ? 1 : 0
  return arch + (on - arch) * (1 - Math.exp(-dt / WYRM_ARCH.tau))
}

/** The body curve's bends, `b` over its tail `a` and `c` behind its head `d`, which faces `face`; its back `arch` (0..1) thrown `way`. */
export function bodyBends(b: Point3, c: Point3, a: Point3, d: Point3, face: Point3, h: FlatDir, way: ArchWay, arch: number): void {
  const back = NECK_BACK + (WYRM_ARCH.back - NECK_BACK) * arch
  const right = WYRM_ARCH.across * way.right * arch
  const up = WYRM_ARCH.up * way.up * arch
  c.x = d.x - face.x * back - h.z * right
  c.y = d.y - face.y * back + 60 + up
  c.z = d.z - face.z * back + h.x * right
  b.x = a.x - h.z * right
  b.y = a.y + Math.max(320, (d.y - a.y) * 0.95) + up
  b.z = a.z + h.x * right
}

/** Segment `i`'s place along the body (0 behind the head): its curve parameter and its girth, tapering to the tail. */
export function segmentT(i: number): number {
  return 0.96 * (1 - i / WYRM.segments)
}

export function segmentGirth(i: number): number {
  return 1 - 0.45 * (i / (WYRM.segments - 1))
}

export const CRYSTAL_SEGMENTS = [2, 4, 6, 8] as const
