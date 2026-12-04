/**
 * A drag on the ride (#1415, level 8's Overgrowth): a snag slows the car for `seconds`, its speed cut by `depth` at the
 * snag and easing back to the plan's, and the run loses at most `cap` seconds of ride in all. The ride follows its solved
 * time-to-progress (`rideV2`), so the drag holds back the ride's own clock: `draggedFrames` takes what the snags cost out
 * of each frame's step (`CoasterCamera`). Reset with the ride at each run's start.
 */
export interface RideDrag {
  seconds: number
  depth: number
  cap: number
}

/** Snags a run keeps: more than any level grows (`overgrowth.ts`); a later one past it is dropped. */
const MAX_SNAGS = 8

/** Seconds since each snag, on the ride's step. */
const since = new Float64Array(MAX_SNAGS)
let count = 0
let lost = 0
let drag: RideDrag = { seconds: 1, depth: 0, cap: 0 }

/** The share of the plan's speed `s` seconds after a snag: `1 - depth` at once, back to 1 at `seconds`. */
export function snagSpeed(s: number, d: RideDrag): number {
  const left = 1 - Math.min(Math.max(s / d.seconds, 0), 1)
  return 1 - d.depth * left * left
}

/** Seconds of ride one snag has cost `s` seconds after it: the integral of `1 - snagSpeed`. */
export function snagLost(s: number, d: RideDrag): number {
  const left = 1 - Math.min(Math.max(s / d.seconds, 0), 1)
  return (d.depth * d.seconds * (1 - left * left * left)) / 3
}

/** Seconds of ride the snags have cost, each `ages[i]` seconds old: their sum, never past the run's `cap`. */
export function dragLost(ages: ArrayLike<number>, n: number, d: RideDrag): number {
  let sum = 0
  for (let i = 0; i < n; i++) sum += snagLost(ages[i], d)
  return Math.min(sum, d.cap)
}

/** A snag now. */
export function snagRide(d: RideDrag): void {
  drag = d
  if (count < MAX_SNAGS) since[count++] = 0
}

/** `frames` of ride (at 60 a second) less what the snags cost over them; the snags age by the frames asked for. */
export function draggedFrames(frames: number): number {
  if (count === 0 || lost >= drag.cap) return frames
  for (let i = 0; i < count; i++) since[i] += frames / 60
  const now = dragLost(since, count, drag)
  const step = now - lost
  lost = now
  return Math.max(0, frames - 60 * step)
}

/** Seconds of ride this run has lost to snags so far. */
export function rideDragLost(): number {
  return lost
}

export function resetRideDrag(): void {
  count = 0
  lost = 0
}
