/** Two squared distances closer than this share of each other are one distance: a `sin` another Chrome rounds differently moves them by less. */
const SAME_DISTANCE = 1e-9

/**
 * Sorts the model player's targets nearest first, two as far away as each other by id. A champion's bearers stand the same way out
 * either side of the rider, so which one took the shot was the last bit of a float: level 5's run parted there between
 * two Chrome versions, and its flicker count with it (#3298).
 */
export function nearerTarget(a: { id: string; d: number }, b: { id: string; d: number }): number {
  const gap = a.d - b.d
  if (Math.abs(gap) > SAME_DISTANCE * Math.max(a.d, b.d)) return gap
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}
