import { overlap, popupBox, popupPlace, type Box, type PopupSize } from './hitPopupPlace'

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
