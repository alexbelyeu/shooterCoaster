/** Room the popup needs (CSS px): `+100` in `.score-popup--hit`, its climb (`ScorePopups`), and the gap to the weak point. */
export const HIT_POPUP = { width: 56, height: 28, rise: 60, gap: 10 } as const

/**
 * A boss hit's popup (#2252) stays off the weak point the rider is still shooting. Its left / top, where its climb ends up level with the weak point's middle, for one drawn at (`x`, `y`) with a
 * radius of `r` px in a frame `frameWidth` wide: on its right, on its left when that runs out of the frame, else above it.
 */
export function hitPopupPlace(x: number, y: number, r: number, frameWidth: number): { x: number; y: number } {
  const { width, height, rise, gap } = HIT_POPUP
  const beside = y - height / 2 + rise / 2
  if (x + r + gap + width <= frameWidth) return { x: x + r + gap, y: beside }
  if (x - r - gap - width >= 0) return { x: x - r - gap - width, y: beside }
  return { x: Math.min(Math.max(x - width / 2, 0), frameWidth - width), y: Math.max(y - r - gap - height, rise) }
}

/** A trick shot's call (#2459): the longest, "Last Chance!", over its points; `head` holds the score and the timer, `foot` the Showstopper's button and the combo meter. */
export const TRICK_POPUP = { width: 200, height: 56, margin: 8, head: 106, foot: 150 } as const

/** Where a trick's call starts for a target at (`x`, `y`): centred on it, whole in the frame and clear of its head and foot, since a Last Chance is at the edge. */
export function trickPopupPlace(x: number, y: number, frameWidth: number, frameHeight: number): { screenX: number; screenY: number } {
  const { width, height, margin, head, foot } = TRICK_POPUP
  return {
    screenX: Math.max(margin, Math.min(x - width / 2, frameWidth - width - margin)),
    screenY: Math.max(HIT_POPUP.rise + head, Math.min(y, frameHeight - foot - height)),
  }
}

/** Most room any other popup needs across (px): a penalty with its warning. */
const POPUP_WIDTH = 300
/** Clear air under a board, its cast shadow included (px). */
const BOARD_GAP = 12

/** A board hung top centre (the Barker's, the boss's, a wave's card), as laid out: its drop on the hook doesn't count. */
export type TopBoard = Pick<HTMLElement, 'offsetWidth' | 'offsetTop' | 'offsetHeight'>

/** The tops a popup climbs between, stopping under any of `boards` it would cross; one above a board climbs on from it (a trick's is taller: its call, its points and the multiplier). One off the top of the screen stays there. */
export function popupClimb(
  { screenX, screenY, hit, trick }: { screenX: number; screenY: number; hit?: boolean; trick?: number },
  frameWidth: number,
  boards: Iterable<TopBoard>,
): { startY: number; endY: number } {
  let endY = screenY - HIT_POPUP.rise
  if (screenY > 0)
    for (const { offsetWidth, offsetTop, offsetHeight } of boards) {
      const left = (frameWidth - offsetWidth) / 2
      if (screenY + (trick ? TRICK_POPUP.height : 0) + HIT_POPUP.height > offsetTop && screenX < left + offsetWidth && screenX + (hit ? HIT_POPUP.width : POPUP_WIDTH) > left) endY = Math.max(endY, offsetTop + offsetHeight + BOARD_GAP)
    }
  return { startY: Math.max(screenY, endY), endY }
}
