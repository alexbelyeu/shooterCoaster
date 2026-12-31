/**
 * Belay duty (#1391), pure: level 6's pests go for the climbers. A pest that lands within `BELAY.reach` of a free climber
 * (on its wall, or anywhere on the floor for one on the floor) claims the nearest one and crawls to them in
 * `arrivalSeconds` (2.5–4 s, further takes longer); their chevron blinks amber while it is within `BELAY.dangerRadius`.
 * Shot on its way, the climber is saved: `BELAY.saveBonus`. If it gets there, they peel off onto their rope: a whipper,
 * which costs the combo but no points. A climber is saved at most once, so `belayMaxBonus` is what `maxScore` holds.
 * The runtime that holds the climbers and hunts is `belayBoard.ts`; the events and words the core listens for are
 * `belayEvent.ts`, so only the gym's chunk downloads this module (#1682). No React or three.js imports.
 */
import type { EnemyWave } from '@/types/level'

export const BELAY = {
  /** How far a pest on a climber's wall goes for them, world units (the climbers stand `BYSTANDER_SPACING` 90 apart). */
  reach: 700,
  /** The same for a pest on the floor, measured across the floor to the foot of the climber's wall. */
  floorReach: 700,
  /** The approach: `minS` from right beside them, `maxS` from the edge of reach, so it can be shot on the way. */
  minS: 2.5,
  maxS: 4,
  /** Within this of the climber the chevron blinks. */
  dangerRadius: 400,
  /** Where it stops: this short of the climber, beside them, not in them. */
  gap: 14,
  /** A pest claims a climber only in its first seconds in play (as it lands), not later on its wanderings. */
  claimWindowS: 1.5,
  /** A climber off the rider's screen this long (the car has moved on) is given up: no whipper the rider could not see. */
  lostS: 0.75,
  saveBonus: 25,
} as const

export interface Point {
  x: number
  y: number
  z: number
}

export interface BelayCandidate extends Point {
  /** Its wall: a pest on a wall takes climbers on the same one first. */
  wall: unknown
  /** Free to be hunted: not hunted now, never saved, not whipped. */
  free: boolean
  /** On the rider's screen: a pest only goes for a climber the rider can see, so a whipper is never out of sight. */
  inView: boolean
}

/**
 * The climber a pest at `p` goes for: the nearest free one in reach and in view, or -1. A pest on a wall (`wall` set) measures
 * straight to them and takes one on its own wall first; with none there it glides to one on another (level 6's lanternflies land
 * on the roof, a perch no climber is on). One on the floor (`wall` null) measures across the floor to any climber.
 */
export function pickClimber(p: Point, wall: unknown, climbers: readonly BelayCandidate[]): number {
  let best = -1
  let bestD = Infinity
  let bestOwn = false
  for (let i = 0; i < climbers.length; i++) {
    const c = climbers[i]
    if (!c.free || !c.inView) continue
    const own = wall !== null && c.wall === wall
    if (bestOwn && !own) continue
    const d = wall !== null ? distance(p, c) : floorDistance(p, c)
    if (d <= (wall !== null ? BELAY.reach : BELAY.floorReach) && (d < bestD || (own && !bestOwn))) {
      best = i
      bestD = d
      bestOwn = own
    }
  }
  return best
}

/** Never on a held frame while a test steps the level (`stepped`): how many a runner holds decided which step a climber React had just mounted was claimed on (#2865). `last` is NaN on its first frame. */
export function mayClaim(landedAt: number, time: number, last: number, stepped: boolean): boolean {
  return time - landedAt <= BELAY.claimWindowS && (!stepped || time > last)
}

/** Seconds a pest `d` from its climber takes to reach them: `minS` beside them to `maxS` at the edge of reach. */
export function arrivalSeconds(d: number, onWall: boolean): number {
  const f = Math.min(1, Math.max(0, d / (onWall ? BELAY.reach : BELAY.floorReach)))
  return BELAY.minS + (BELAY.maxS - BELAY.minS) * f
}

/** How far along its approach it is, 0..1, `elapsed` s into an `arrival` s hunt: it sets off slowly and keeps going. */
export function approachProgress(elapsed: number, arrival: number): number {
  const t = Math.min(1, Math.max(0, elapsed / arrival))
  return t * t * (2 - t)
}

/** Whether a hunt gives up its climber, last on the rider's screen at `seenAt`. */
export function lostSight(seenAt: number, time: number): boolean {
  return time - seenAt > BELAY.lostS
}

/** Whether a hunting pest `d` from its climber puts them in danger: the chevron blinks. */
export function inDanger(d: number): boolean {
  return d <= BELAY.dangerRadius
}

/** Times a second the chevron turns amber in danger, and its hunter glows (`huntTint.hot.ts`). */
const DANGER_BLINK_HZ = 4

/** Whether the danger blink is on its amber beat at game time `time`: one clock for the climber and its hunter (#3210). */
export function dangerBlink(time: number): boolean {
  return Math.floor(time * DANGER_BLINK_HZ * 2) % 2 === 0
}

/** The most a roster's saves can score: each climber saved once (only climbers can be saved). */
export function belayMaxBonus(waves: readonly EnemyWave[]): number {
  return waves.reduce((sum, w) => sum + (w.bystanders?.type === 'climber' ? w.bystanders.count : 0), 0) * BELAY.saveBonus
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
}

export function floorDistance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.z - b.z)
}
