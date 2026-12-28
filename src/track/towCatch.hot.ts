/**
 * The catch over a track's tow (#1888): the hook locks on as the rails end, and the car drops on the line and springs back.
 */

/** Emitted once by the blimp carrying the car when its hook locks on (the Golden Blimp or the `TowCarrier`). */
export const BLIMP_GRAPPLE_EVENT = 'blimp:grapple'
/** The hand-off at the tow's end (#1890), each once by the carrying blimp: the car set down on the rails, the hook let go. */
export const BLIMP_SET_DOWN_EVENT = 'blimp:setDown'
export const BLIMP_RELEASE_EVENT = 'blimp:release'
/** The Golden Blimp's gondola hatch opened or shut (#1889), with `'open'` or `'shut'`. */
export const BLIMP_HATCH_EVENT = 'blimp:hatch'
/** The Golden Blimp, beaten, hitting the ground, with where (a `Vector3`, read at once: it is reused). */
export const BLIMP_CRASH_EVENT = 'blimp:crash'

/**
 * The jolt as the line takes the car's weight: it falls `depth` eye heights (at most) in `fall` seconds and springs back
 * past where it was, still by `seconds`; the nose dips `pitch` radians with it.
 */
export const TOW_JOLT = { depth: 0.6, fall: 0.07, spring: 0.5, seconds: 0.4, pitch: 0.05 } as const

/** How far down the car is jolted (a share of `TOW_JOLT.depth`, negative springing back up), `since` s after the catch. */
export function towJolt(since: number): number {
  const fall = TOW_JOLT.fall
  const spring = TOW_JOLT.spring
  const seconds = TOW_JOLT.seconds
  if (since <= 0 || since >= seconds) return 0
  const x = since / fall
  return x * Math.exp(1 - x) * Math.cos((2 * Math.PI * (since - fall)) / spring) * (1 - since / seconds)
}

/**
 * The set-down at the tow's end (#1890): the car settles onto the rails with the catch's jolt, shallower (`depth` eye
 * heights) and quicker (still by `seconds`).
 */
export const TOW_SETTLE = { depth: 0.25, seconds: 0.3 } as const

/** How far down the car settles, `since` s after it touched the rails, as a share of `TOW_JOLT.depth` (as `towJolt`). */
export function towSettle(since: number): number {
  return (towJolt((since * TOW_JOLT.seconds) / TOW_SETTLE.seconds) * TOW_SETTLE.depth) / TOW_JOLT.depth
}
