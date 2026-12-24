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

/** An area of the screen (CSS px). */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** `box` with `by` px more on every side. */
export const grown = ({ x, y, w, h }: Box, by: number): Box => ({ x: x - by, y: y - by, w: w + 2 * by, h: h + 2 * by })

/** `box` out to whole pixels: the browser can round a call set on a fractional edge to just over it (#2549). */
const wholePx = ({ x, y, w, h }: Box): Box => {
  const left = Math.floor(x)
  const top = Math.floor(y)
  return { x: left, y: top, w: Math.ceil(x + w) - left, h: Math.ceil(y + h) - top }
}

/** The area two boxes share (px²). */
export const overlap = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

/** A trick shot's call (#2459): the longest, "Last Chance!", over its points and the multiplier; `head` holds the score and the timer, `foot` the Showstopper's button and the combo meter. */
export const TRICK_POPUP = { width: 200, height: 84, rise: 12, margin: 8, head: 106, foot: 150 } as const
/** Half the square round the target just hit where the next one tends to be (px). */
const TARGET_REACH = 48

/** What a trick's call covers from its start to the end of its climb. */
export const trickPopupBox = (x: number, startY: number): Box =>
  ({ x, y: startY - TRICK_POPUP.rise, w: TRICK_POPUP.width, h: TRICK_POPUP.height + TRICK_POPUP.rise })

/**
 * Where a trick's call goes for a target at (`x`, `y`) (#2513): whole in the frame, clear of its head and foot and of every
 * box in `keepOut`, then of the `boards`, then off the target, as far as there is room, and as near it as that allows.
 */
export function trickPopupPlace(x: number, y: number, frameWidth: number, frameHeight: number, keepOut: readonly Box[], boards: readonly Box[] = []): { screenX: number; startY: number; endY: number } {
  const { width, height, rise, margin, head, foot } = TRICK_POPUP
  const target = grown({ x, y, w: 0, h: 0 }, TARGET_REACH)
  const kept = keepOut.map(wholePx)
  const hung = boards.map(wholePx)
  const lefts = [x - width / 2]
  const tops = [y - height / 2]
  for (const b of [target, ...kept, ...hung]) {
    lefts.push(b.x - width, b.x + b.w)
    tops.push(b.y - height, b.y + b.h + rise)
  }
  let best = { screenX: 0, startY: 0, endY: 0 }
  let least = Infinity
  for (const left of lefts)
    for (const top of tops) {
      const screenX = Math.max(margin, Math.min(left, frameWidth - width - margin))
      const startY = Math.max(head + rise, Math.min(top, frameHeight - foot - height))
      const box = trickPopupBox(screenX, startY)
      let cost = Math.hypot(screenX + width / 2 - x, startY + height / 2 - y) + overlap(box, target)
      for (const b of hung) cost += 100 * overlap(box, b)
      for (const b of kept) cost += 1e5 * overlap(box, b)
      if (cost < least) {
        least = cost
        best = { screenX, startY, endY: startY - rise }
      }
    }
  return best
}

/** Most room any other popup needs across (px): a penalty with its warning. */
const POPUP_WIDTH = 300
/** Clear air under a board, its cast shadow included (px). */
const BOARD_GAP = 12

/** A board hung top centre (the Barker's, the boss's, a wave's card), as laid out: its drop on the hook doesn't count. */
export type TopBoard = Pick<HTMLElement, 'offsetWidth' | 'offsetTop' | 'offsetHeight'>

/** A board's box with the clear air round it. */
export const boardBox = ({ offsetWidth, offsetTop, offsetHeight }: TopBoard, frameWidth: number): Box =>
  grown({ x: (frameWidth - offsetWidth) / 2, y: offsetTop, w: offsetWidth, h: offsetHeight }, BOARD_GAP)

/** The tops a popup climbs between, stopping under any of `boards` it would cross; one above a board climbs on from it. One off the top of the screen stays there. */
export function popupClimb(
  { screenX, screenY, hit }: { screenX: number; screenY: number; hit?: boolean },
  frameWidth: number,
  boards: Iterable<TopBoard>,
): { startY: number; endY: number } {
  let endY = screenY - HIT_POPUP.rise
  if (screenY > 0)
    for (const { offsetWidth, offsetTop, offsetHeight } of boards) {
      const left = (frameWidth - offsetWidth) / 2
      if (screenY + HIT_POPUP.height > offsetTop && screenX < left + offsetWidth && screenX + (hit ? HIT_POPUP.width : POPUP_WIDTH) > left) endY = Math.max(endY, offsetTop + offsetHeight + BOARD_GAP)
    }
  return { startY: Math.max(screenY, endY), endY }
}
