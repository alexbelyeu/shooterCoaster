/**
 * Flash Freeze (#1381, level 4's special mechanic, `docs/levels/level4.md`): on a level with `combat.freeze`, every kill
 * leaves an ice statue where the enemy was. A statue is solid ice: it takes any shot that reaches it before the enemy
 * behind it (and that shot shatters it, for `FLASH_FREEZE.shatterBonus`), until it has fallen (a flier drops like a
 * stone) or sunk (a ground enemy stands frozen, then sinks). Pure: `EnemyBase` runs a statue; what a shot meets first is
 * `bulletMotion.hot.ts` `nearestIceOnSegment`, which the bullet pool and the e2e player both call.
 */

export const FLASH_FREEZE = {
  /** Game seconds a statue stands from the kill pop's end: past it, it is gone and blocks nothing. */
  seconds: 1.5,
  /** A flier hangs frozen this long before it drops. */
  airHold: 0.2,
  /** Its drop's pull, world units / s² (a skua at 120 up meets the snow in ~1 s). */
  gravity: 260,
  /** A ground enemy stands frozen this long, then sinks `sinkDepth` by `seconds`. */
  groundHold: 0.9,
  sinkDepth: 70,
  /** A shatter's base points, before the combo multiplier: bonus score, outside `maxScore` like the Yeti's snowballs. */
  shatterBonus: 5,
} as const

/** Bus event of a statue shot to pieces: `StatueShatteredEvent`, one payload reused, read it synchronously. */
export const STATUE_SHATTERED_EVENT = 'statue:shattered'

export interface StatueShatteredEvent {
  position: Point
  /** Its bonus at the combo multiplier of the moment, as scored. */
  score: number
  multiplier: number
}

/** How a statue leaves: a flier drops, a ground enemy sinks. */
export type StatueFall = 'drop' | 'sink'

/** Whether a statue `age` game seconds old still stands (and blocks a shot). */
export function statueStands(age: number): boolean {
  return age < FLASH_FREEZE.seconds
}

/** How far below where it froze a statue is at `age`. */
export function statueDrop(age: number, fall: StatueFall): number {
  if (fall === 'drop') {
    const t = Math.max(0, age - FLASH_FREEZE.airHold)
    return 0.5 * FLASH_FREEZE.gravity * t * t
  }
  const span = FLASH_FREEZE.seconds - FLASH_FREEZE.groundHold
  const t = Math.min(1, Math.max(0, (age - FLASH_FREEZE.groundHold) / span))
  return FLASH_FREEZE.sinkDepth * t * t
}

/** A point in the world. */
export interface Point {
  x: number
  y: number
  z: number
}

/** One kill's statue: where it is now, its hit sphere (the enemy's), its age in game seconds and whether it is broken. */
export interface Statue extends Point {
  radiusSq: number
  age: number
  fall: StatueFall
  shattered: boolean
}

export function createStatue(at: Point, radius: number, fall: StatueFall): Statue {
  return { x: at.x, y: at.y, z: at.z, radiusSq: radius * radius, age: 0, fall, shattered: false }
}

/** Unbroken and not yet fallen: it takes a shot. */
export function standing(statue: Statue): boolean {
  return !statue.shattered && statueStands(statue.age)
}

/** A shot breaks this statue, and only it: its bonus points, or 0 when it was already broken or fallen. */
export function shatter(statue: Statue): number {
  if (!standing(statue)) return 0
  statue.shattered = true
  return FLASH_FREEZE.shatterBonus
}
