/**
 * The catch over a track's tow (#1888): the hook locks on as the rails end, and the car drops on the line and springs back.
 */

/** Emitted once by the blimp carrying the car when its hook locks on (the Golden Blimp or the `TowCarrier`). */
export const BLIMP_GRAPPLE_EVENT = 'blimp:grapple'

/**
 * The jolt as the line takes the car's weight: it falls `depth` eye heights (at most) in `fall` seconds and springs back
 * past where it was, still by `seconds`; the nose dips `pitch` radians with it.
 */
export const TOW_JOLT = { depth: 0.6, fall: 0.07, spring: 0.5, seconds: 0.4, pitch: 0.05 } as const

/** How far down the car is jolted (a share of `TOW_JOLT.depth`, negative springing back up), `since` s after the catch. */
export function towJolt(since: number): number {
  const { fall, spring, seconds } = TOW_JOLT
  if (since <= 0 || since >= seconds) return 0
  const x = since / fall
  return x * Math.exp(1 - x) * Math.cos((2 * Math.PI * (since - fall)) / spring) * (1 - since / seconds)
}
