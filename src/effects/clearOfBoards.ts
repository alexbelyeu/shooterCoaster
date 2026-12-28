import { HIT_POPUP, overlap, popupPlace, type Box, type PopupSize } from './hitPopupPlace'

/** A popup on screen: its size and where it stands. */
export interface PlacedPopup {
  size: PopupSize
  screenX: number
  startY: number
  endY: number
  /** A boss hit's or a fading one: it stays where it is under a board, and goes under a sign. */
  hit?: boolean
  leaving?: boolean
  /** Moved aside since it landed. */
  moved?: boolean
}

/** What a popup covers over its whole climb. */
export const placedBox = ({ size, screenX, startY, endY }: PlacedPopup): Box => ({ x: screenX, y: endY, w: size.width, h: size.height + startY - endY })

const touchesAny = (p: PlacedPopup, boxes: readonly Box[]) => boxes.some((b) => overlap(placedBox(p), b) > 0)

/** A boss hit's popup at its `climb`, or beside it when a sign (the showman's call, #2941) is in the way. */
export function climbClearOf(climb: { startY: number; endY: number }, screenX: number, frameWidth: number, frameHeight: number, signs: readonly Box[]): { screenX: number; startY: number; endY: number } {
  if (!touchesAny({ size: HIT_POPUP, screenX, ...climb }, signs)) return { screenX, ...climb }
  return popupPlace(HIT_POPUP, screenX + HIT_POPUP.width / 2, climb.startY + HIT_POPUP.height / 2, frameWidth, frameHeight, signs)
}

/** `popups` without the ones over one of `signs`: where the screen has no clear place left, the sign wins. */
export const offSigns = <P extends PlacedPopup>(popups: readonly P[], signs: readonly Box[]): P[] => popups.filter((p) => !touchesAny(p, signs))

/** `popups` with the ones under a newly hung board or sign moved aside, each clear of the others too (#2914); one that can't get clear of a sign goes (#2941). */
export function clearOfBoards<P extends PlacedPopup>(popups: readonly P[], frameWidth: number, frameHeight: number, keepOut: readonly Box[], boards: readonly Box[], signs: readonly Box[] = []): P[] {
  const covered = (p: P) => !p.hit && !p.leaving && touchesAny(p, [...boards, ...signs])
  const taken = [...boards, ...popups.filter((p) => !covered(p)).map(placedBox)]
  const placed = popups.map((p) => {
    if (!covered(p)) return p
    const { size, screenX, startY } = p
    const moved = { ...p, ...popupPlace(size, screenX + size.width / 2, startY + size.height / 2, frameWidth, frameHeight, [...keepOut, ...signs], taken), moved: true }
    taken.push(placedBox(moved))
    return moved
  })
  return offSigns(placed, signs)
}
