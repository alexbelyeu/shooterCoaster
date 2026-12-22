/** Where a boss hit's score popup goes (#2252): beside the weak point, clear of it, since the rider is still shooting it. Pure. */

/** Room the popup needs (CSS px): `+100` in `.score-popup--hit`, its climb (`ScorePopups`), and the gap to the weak point. */
export const HIT_POPUP = { width: 56, height: 28, rise: 60, gap: 10 } as const

/**
 * The popup's left / top where its climb ends up level with the weak point's middle, for one drawn at (`x`, `y`) with a
 * radius of `r` px in a frame `frameWidth` wide: on its right, on its left when that runs out of the frame, else above it.
 */
export function hitPopupPlace(x: number, y: number, r: number, frameWidth: number): { x: number; y: number } {
  const { width, height, rise, gap } = HIT_POPUP
  const beside = y - height / 2 + rise / 2
  if (x + r + gap + width <= frameWidth) return { x: x + r + gap, y: beside }
  if (x - r - gap - width >= 0) return { x: x - r - gap - width, y: beside }
  return { x: Math.min(Math.max(x - width / 2, 0), frameWidth - width), y: Math.max(y - r - gap - height, rise) }
}
