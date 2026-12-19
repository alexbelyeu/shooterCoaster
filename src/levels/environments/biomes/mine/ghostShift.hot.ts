import { CART_LOOP, ORE_STAMP } from './config'

/**
 * The Ghost Shift's machines frame by frame (#1411, #1825): where each ghost cart is on its loop, how high each of the ore
 * stamp's heads is, and the stamp's clock. `Features.tsx` writes them into `machinesMaterial`'s uniforms each frame.
 */

/** How many eighths apart the stamp's heads land (level 10's 2 + 2 + 3). */
export const STAMP_LAND = 2

/** A stamp head's height through its bar, `u` from 0 to 1, as a share of its drop: rests on the ore, rises, holds, drops. */
export function stampLift(u: number): number {
  if (u >= 0.92) return 1 - ((u - 0.92) / 0.08) ** 2
  const k = Math.min(1, Math.max(0, (u - 0.1) / 0.5))
  return k * k * (3 - 2 * k)
}

/** Where head `head` is through its bar, 0 to 1, with the stamp `bars` bars in and `beats` eighths to a bar. */
export function headPhase(bars: number, head: number, beats: number): number {
  const p = bars - (head * STAMP_LAND) / beats
  return p - Math.floor(p)
}

/** Each head's lift into `out` (one per head); all held up (1) while `bars` is below 0, before the shift reaches the stamp. */
export function stampLifts(bars: number, beats: number, out: Float32Array): void {
  for (let k = 0; k < ORE_STAMP.heads; k++) out[k] = bars < 0 ? 1 : stampLift(headPhase(bars, k, beats))
}

/** Cart `cart`'s angle round the loop's ellipse, the first `around` radians round, the rest spaced evenly behind it. */
export function cartAngle(around: number, cart: number): number {
  return (cart * Math.PI * 2) / CART_LOOP.carts + around
}

/** The heading of a cart at angle `a` round the loop: along the ellipse's tangent. */
export function cartYaw(a: number): number {
  return Math.atan2(-CART_LOOP.rx * Math.sin(a), CART_LOOP.rz * Math.cos(a))
}

/** Each cart's place into `out`, four floats a cart: x, z and its heading's cosine and sine. */
export function cartPlaces(around: number, out: Float32Array): void {
  for (let k = 0; k < CART_LOOP.carts; k++) {
    const a = cartAngle(around, k)
    const yaw = cartYaw(a)
    out[k * 4] = CART_LOOP.x + CART_LOOP.rx * Math.cos(a)
    out[k * 4 + 1] = CART_LOOP.z + CART_LOOP.rz * Math.sin(a)
    out[k * 4 + 2] = Math.cos(yaw)
    out[k * 4 + 3] = Math.sin(yaw)
  }
}

/** Which clock the stamp keeps: none yet, the score's grid (the audio clock), or the game's. */
export const STAMP_CLOCK = { none: 0, score: 1, game: 2 } as const
export type StampClockSource = (typeof STAMP_CLOCK)[keyof typeof STAMP_CLOCK]

/** The stamp's clock: in bars (`bars`), its whole bar (-1 till the shift reaches it), and the source it last kept. */
export interface StampClock {
  source: StampClockSource
  /** Added to the game's clock so it carries on from the score's bar when the score drops out (pause, a crossfade). */
  offset: number
  bars: number
  bar: number
}

/**
 * Steps the stamp's clock to `sourceBars`, bars on `source`'s clock, and says whether a head lands this frame (a new bar,
 * once `started`). Dropping to the game's clock carries on from the score's bar, so the heads don't jump; going back to
 * the score snaps to its beat, and no head lands on the frame the source switches, so the pound is never off the beat.
 */
export function tickStampClock(c: StampClock, source: StampClockSource, sourceBars: number, started: boolean): boolean {
  const switched = source !== c.source
  if (switched) c.offset = source === STAMP_CLOCK.game && c.source !== STAMP_CLOCK.none ? c.bars - sourceBars : 0
  c.source = source
  c.bars = sourceBars + c.offset
  const bar = started ? Math.floor(c.bars) : -1
  const lands = !switched && bar >= 0 && c.bar >= 0 && bar !== c.bar
  c.bar = bar
  return lands
}
