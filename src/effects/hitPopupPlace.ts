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

/** The area two boxes share (px²). */
export const overlap = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

/** Room a popup needs (CSS px); its width is set to it in `global.css`. */
export interface PopupSize {
  width: number
  height: number
}
/** A kill's points (#2899), `+375 ×5`. */
export const KILL_POPUP: PopupSize = { width: 100, height: 30 }
/** Points with words: a trick shot's call (#2459; the longest, "Last Chance!"), a champion's, the encore's last prize's, a boss's or a penalty's. */
export const SIGN_POPUP: PopupSize = { width: 200, height: 84 }
/** A placed popup's climb, and what it leaves free: `head` holds the score and the timer, `foot` the Showstopper's button and the combo meter. */
export const POPUP_ROOM = { rise: 12, margin: 8, head: 106, foot: 150 } as const
/** Half the square round the target just hit where the next one tends to be (px). */
const TARGET_REACH = 48

/** What a placed popup covers from its start to the end of its climb. */
export const popupBox = ({ width, height }: PopupSize, x: number, startY: number): Box =>
  ({ x, y: startY - POPUP_ROOM.rise, w: width, h: height + POPUP_ROOM.rise })

/**
 * Where a popup goes for a target at (`x`, `y`) (#2513): whole in the frame, clear of its head and foot and of every
 * box in `keepOut`, then of the `boards`, then off the target, as far as there is room, and as near it as that allows.
 */
export function popupPlace(size: PopupSize, x: number, y: number, frameWidth: number, frameHeight: number, keepOut: readonly Box[], boards: readonly Box[] = []): { screenX: number; startY: number; endY: number } {
  const { width, height } = size
  const { rise, margin, head, foot } = POPUP_ROOM
  const target = grown({ x, y, w: 0, h: 0 }, TARGET_REACH)
  const lefts = [x - width / 2]
  const tops = [y - height / 2]
  for (const b of [target, ...keepOut, ...boards]) {
    // On whole pixels: the browser can round a call set on a fractional edge to just over it (#2549).
    lefts.push(Math.floor(b.x) - width, Math.ceil(b.x + b.w))
    tops.push(Math.floor(b.y) - height, Math.ceil(b.y + b.h) + rise)
  }
  let best = { screenX: 0, startY: 0, endY: 0 }
  let least = Infinity
  for (const left of lefts)
    for (const top of tops) {
      const screenX = Math.max(margin, Math.min(left, frameWidth - width - margin))
      const startY = Math.max(head + rise, Math.min(top, frameHeight - foot - height))
      const box = popupBox(size, screenX, startY)
      let cost = Math.hypot(screenX + width / 2 - x, startY + height / 2 - y) + overlap(box, target)
      for (const b of boards) cost += 100 * overlap(box, b)
      for (const b of keepOut) cost += 1e5 * overlap(box, b)
      if (cost < least) {
        least = cost
        best = { screenX, startY, endY: startY - rise }
      }
    }
  return best
}

/** A popup on screen: its size and where it stands. */
export interface PlacedPopup {
  size: PopupSize
  screenX: number
  startY: number
  endY: number
  /** A boss hit's or a fading one: it stays where it is. */
  hit?: boolean
  leaving?: boolean
}

export const placedBox = ({ size, screenX, startY }: PlacedPopup): Box => popupBox(size, screenX, startY)

/** `popups` with the ones under a newly hung board moved aside, each clear of the others too (#2914). */
export function clearOfBoards<P extends PlacedPopup>(popups: readonly P[], frameWidth: number, frameHeight: number, keepOut: readonly Box[], boards: readonly Box[]): P[] {
  const covered = (p: P) => !p.hit && !p.leaving && boards.some((b) => overlap(placedBox(p), b) > 0)
  const taken = [...boards, ...popups.filter((p) => !covered(p)).map(placedBox)]
  return popups.map((p) => {
    if (!covered(p)) return p
    const { size, screenX, startY } = p
    const moved = { ...p, ...popupPlace(size, screenX + size.width / 2, startY + size.height / 2, frameWidth, frameHeight, keepOut, taken) }
    taken.push(placedBox(moved))
    return moved
  })
}

/** Clear air under a board, its cast shadow included (px). */
const BOARD_GAP = 12

/** A board hung top centre (the Barker's, the boss's, a wave's card), as laid out: its drop on the hook doesn't count. */
export type TopBoard = Pick<HTMLElement, 'offsetWidth' | 'offsetTop' | 'offsetHeight'>

/** A board's box with the clear air round it. */
export const boardBox = ({ offsetWidth, offsetTop, offsetHeight }: TopBoard, frameWidth: number): Box =>
  grown({ x: (frameWidth - offsetWidth) / 2, y: offsetTop, w: offsetWidth, h: offsetHeight }, BOARD_GAP)

/** The tops a boss hit's popup climbs between, stopping under any of `boards` it would cross; one above a board climbs on from it. One off the top of the screen stays there. */
export function popupClimb(screenX: number, screenY: number, frameWidth: number, boards: Iterable<TopBoard>): { startY: number; endY: number } {
  let endY = screenY - HIT_POPUP.rise
  if (screenY > 0)
    for (const { offsetWidth, offsetTop, offsetHeight } of boards) {
      const left = (frameWidth - offsetWidth) / 2
      if (screenY + HIT_POPUP.height > offsetTop && screenX < left + offsetWidth && screenX + HIT_POPUP.width > left) endY = Math.max(endY, offsetTop + offsetHeight + BOARD_GAP)
    }
  return { startY: Math.max(screenY, endY), endY }
}
