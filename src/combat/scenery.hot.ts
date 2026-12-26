/** Scenery that answers a shot (#2688): a spot is no collision target, so aim assist, the radar and the hit counts never see it. */
import { segmentHitAt, type Vec3Like } from './projectiles/bulletMotion.hot'

export interface Spot {
  at: Vec3Like
  r: number
  /** The level second it was hit; -1 while it waits, once a run. */
  hitAt: number
  /** Plays its reaction, the first time a run. */
  onHit: () => void
}

/** The running world's spots. */
export const scenery: { spots: readonly Spot[] } = { spots: [] }

/** How long after its hit a piece still takes shots, so holding the trigger on one is no miss. */
const BURST_SECONDS = 1

/** The first spot the segment a→b passes through at level second `now`. */
export function sceneryMet(a: Vec3Like, b: Vec3Like, now: number): Spot | undefined {
  for (let i = 0; i < scenery.spots.length; i++) {
    const { at, r, hitAt } = scenery.spots[i]
    if ((hitAt < 0 || now < hitAt + BURST_SECONDS) && segmentHitAt(a.x, a.y, a.z, b.x, b.y, b.z, at.x, at.y, at.z, r * r) >= 0) return scenery.spots[i]
  }
}

/** ring: rocks and settles. tip: falls on its back. drop: swings down off one corner. spin: whirls and slows. swap: flickers, then its `after` parts stand in its place. fly: off on the wind. burst: gone. */
export type Move = 'ring' | 'tip' | 'drop' | 'spin' | 'swap' | 'fly' | 'burst'

/** A moving part's turn about its pivot, how far it has gone (world units, up and downwind) and whether it shows. */
export interface MovePose {
  rx: number
  ry: number
  rz: number
  up: number
  out: number
  shown: boolean
}

/** Past this a piece holds still. */
export const MOVE_SECONDS = 5
/** A swapped piece flickers this long. */
const FLICKER_SECONDS = 0.7

/** Writes the pose `age` seconds after the hit to `out`; at rest before it (`age` < 0). */
export function movePose(move: Move, age: number, out: MovePose): MovePose {
  const t = Math.max(0, age)
  const fall = Math.exp(-2 * t) * Math.cos(9 * t)
  out.rx = move === 'ring' ? Math.exp(-0.9 * t) * Math.sin(8 * t) : move === 'tip' ? -1.4 * (1 - Math.abs(fall)) : 0
  out.ry = move === 'spin' ? 24 * (1 - Math.exp(-t)) : 0
  out.rz = move === 'drop' ? 1.3 * (1 - fall) : move === 'fly' ? Math.sin(5 * t) / 2 : 0
  out.up = move === 'fly' ? 14 * t : 0
  out.out = move === 'fly' ? 30 * t * t : 0
  out.shown = age < 0 || (move === 'swap' ? t < FLICKER_SECONDS && t % 0.2 < 0.1 : move === 'fly' ? t < MOVE_SECONDS : move !== 'burst')
  return out
}
