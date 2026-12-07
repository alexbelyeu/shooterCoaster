import type { EchoPing } from '@/combat/echo'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { FrameRule } from './bossAim.hot'
import { clamp01, smooth, type FlatDir, type LeadTiming } from './bossCycle.hot'
import type { Point3 } from './bossProjectile.hot'

/**
 * The Mine Wyrm (level 10, #1337): blind, it hunts by sound. Its head holds `ahead` of the rider on their heading, swaying
 * `sway` across it, framed by `frameAnchor` (`above`, `minClearance`, `maxLookSlope`); its body arcs back down into the
 * rock `tailAhead` further on and `tailSide` across, under the floor by `tailUnder`.
 */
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
  /** Body segments behind the head, each one `segment` long at rest. */
  segments: 13,
  segment: 150,
  /** How fast it eases to its anchor, seconds. */
  followTau: 0.18,
} as const satisfies FrameRule & Record<string, number>

/** The level-1 Blimp's helix heading (`GoldenBlimp.tsx`): it holds where the rider looks through the mine's helix too. */
export const WYRM_HEADING: LeadTiming = { rateTau: 0.6, headingTau: 0.4, lead: 0.4 }

/** It bursts out of the rock over `riseS`, from `depth` under where it holds. */
export const WYRM_RISE = { riseS: 1.6, depth: 800 } as const

/**
 * One hunt, `period` s from `first`: it waits surfaced (`idleS`), hears and rears, its ear crystals flaring and its head
 * turning to the sound (`tellS`), strikes (`lungeS`), holds its bite (`holdS`, the roof shaking rocks loose), draws back
 * (`backS`), then dives into the rock and surfaces again (`diveS`, its back crystals sunk and shut).
 */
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
  if (h.stage === Stage.Lunge) return h.k * h.k * (3 - 2 * h.k)
  if (h.stage === Stage.Hold) return 1
  if (h.stage === Stage.Back) return 1 - smooth(h.k)
  return 0
}

/** How far it has reared back, 0..1: up through the tell, snapping down into the strike. */
export function rearAmount(h: HuntState): number {
  if (h.stage === Stage.Tell) return smooth(h.k)
  if (h.stage === Stage.Lunge) return 1 - smooth(Math.min(1, h.k * 2))
  return 0
}

/** How deep in the rock its front half is through a dive, 0..1: down, a beat under, then up. */
export function diveSink(h: HuntState): number {
  return h.stage === Stage.Dive ? Math.sin(Math.PI * h.k) ** 0.6 : 0
}

/** Its back crystals are sunk and shut through its dives (#1059). */
export function crystalsShut(h: HuntState): boolean {
  return h.stage === Stage.Dive
}

/** Whether a strike's bite landed between two frames' hunts: the roof shakes rocks loose. */
export function biteBetween(prev: HuntState, now: HuntState): boolean {
  return now.stage === Stage.Hold && (prev.stage !== Stage.Hold || prev.cycle !== now.cycle)
}

/** Whether a new tell began between two frames: where it latches what it heard. */
export function tellBegan(prev: HuntState, now: HuntState): boolean {
  return now.stage === Stage.Tell && (prev.stage !== Stage.Tell || prev.cycle !== now.cycle)
}

/** Its ear crystals: lit through the tell, and a flash for `flashS` after each echo it hears. */
export const WYRM_EARS = { flashS: 0.35, flash: 0.6 } as const

export function earFlare(h: HuntState, sinceHeard: number): number {
  const tell = h.stage === Stage.Tell ? smooth(Math.min(1, h.k * 3)) : h.stage === Stage.Lunge ? 1 - h.k : 0
  const heard = sinceHeard >= 0 && sinceHeard < WYRM_EARS.flashS ? WYRM_EARS.flash * (1 - sinceHeard / WYRM_EARS.flashS) : 0
  return Math.max(tell, heard)
}

/**
 * What it hears (`seconds`): an echo sent no more than this long ago, and not one off its own body (`selfRadius` of its
 * head or a back crystal): it can't hear itself, so a rider shooting only at it brings it to the car.
 */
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

/**
 * The newest echo it hears at game time `now` into `out`, true; false when it hears none, and it goes for the car. A ping
 * sent after `now` is a previous run's (the clock restarts on a Retry).
 */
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

/**
 * Its strike's reach in the rider's frame (#1337, `bossFramedShare`): `ahead` of the camera on heading `h` from `minAhead`
 * to `maxAhead`, across it no more than `sideShare` of that, from `below` to `above` the camera's height. The car itself
 * clamps to `minAhead` in front of it, so a strike at the car stops a bite short of the windscreen.
 */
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

/** The head's sway across the rider's heading `age` s in. */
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

/** How far under its hold the whole front is pushed: rising out of the rock, diving, and sinking away on defeat. */
export const WYRM_DEFEAT = { sinkS: 2.4, depth: 1000, burstEvery: 0.5, bursts: 4 } as const

export function sinkDepth(age: number, h: HuntState, sinceDefeat: number, diving: number): number {
  const rise = WYRM_RISE.depth * (1 - smooth(clamp01(age / WYRM_RISE.riseS)))
  const dive = WYRM_HUNT.sink * Math.max(diveSink(h), diving)
  const fall = sinceDefeat < 0 ? 0 : WYRM_DEFEAT.depth * smooth(clamp01(sinceDefeat / WYRM_DEFEAT.sinkS))
  return rise + dive + fall
}

/**
 * Once its back crystals are broken it dives (`diveS`) and resurfaces jaws open on its heart, open but through each dive;
 * its last volley drops a rock every `volleyEvery` s. `diving` is how deep that dive is, 0..1.
 */
export const WYRM_HEART = { diveS: 1.8, volleyEvery: 1.1 } as const

export function heartDive(sinceHeart: number): number {
  return sinceHeart < 0 || sinceHeart >= WYRM_HEART.diveS ? 0 : Math.sin(Math.PI * (sinceHeart / WYRM_HEART.diveS)) ** 0.6
}

/**
 * A point on its body's curve, `t` from its tail in the rock (0) to its head (1): a cubic from the tail `a`, up through
 * `b` and `c` behind the head, to the head `d`. Into `out`; its tangent (unnormalised) into `tan`.
 */
export function bodyPoint(out: Point3, tan: Point3, a: Point3, b: Point3, c: Point3, d: Point3, t: number): void {
  const u = 1 - t
  const w0 = u * u * u
  const w1 = 3 * u * u * t
  const w2 = 3 * u * t * t
  const w3 = t * t * t
  out.x = w0 * a.x + w1 * b.x + w2 * c.x + w3 * d.x
  out.y = w0 * a.y + w1 * b.y + w2 * c.y + w3 * d.y
  out.z = w0 * a.z + w1 * b.z + w2 * c.z + w3 * d.z
  const d0 = 3 * u * u
  const d1 = 6 * u * t
  const d2 = 3 * t * t
  tan.x = d0 * (b.x - a.x) + d1 * (c.x - b.x) + d2 * (d.x - c.x)
  tan.y = d0 * (b.y - a.y) + d1 * (c.y - b.y) + d2 * (d.y - c.y)
  tan.z = d0 * (b.z - a.z) + d1 * (c.z - b.z) + d2 * (d.z - c.z)
}

/** Segment `i`'s place along the body (0 behind the head): its curve parameter and its girth, tapering to the tail. */
export function segmentT(i: number): number {
  return 0.96 * (1 - i / WYRM.segments)
}

export function segmentGirth(i: number): number {
  return 1 - 0.45 * (i / (WYRM.segments - 1))
}

/** The segments its four weak-point crystals ride on, behind the head. */
export const CRYSTAL_SEGMENTS = [2, 4, 6, 8] as const
