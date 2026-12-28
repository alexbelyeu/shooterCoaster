import { describe, expect, it } from 'vitest'
import { clearOfBoards, placedBox, type PlacedPopup } from './clearOfBoards'
import { KILL_POPUP, POPUP_ROOM, SIGN_POPUP, boardBox, overlap, type PopupSize } from './hitPopupPlace'

describe('clearOfBoards', () => {
  const card = boardBox({ offsetWidth: 270, offsetTop: 200, offsetHeight: 80 }, 960)
  const at = (screenX: number, startY: number, size: PopupSize = KILL_POPUP): PlacedPopup => ({ size, screenX, startY, endY: startY - POPUP_ROOM.rise })
  const clear = (popups: PlacedPopup[]) => clearOfBoards(popups, 960, 540, [], [card])

  it('moves popups on one spot under a card each to a place of its own', () => {
    const boxes = clear([at(430, 225), at(430, 225), at(430, 225), at(380, 200, SIGN_POPUP)]).map(placedBox)
    boxes.forEach((box, i) => {
      for (const b of [card, ...boxes.slice(0, i)]) expect(overlap(box, b), `popup ${i}`).toBe(0)
    })
  })

  it('moves one clear of a later popup the card leaves alone', () => {
    const [alone] = clear([at(430, 225)])
    const [moved, stayed] = clear([at(430, 225), alone])
    expect(stayed).toBe(alone)
    expect(overlap(placedBox(moved), placedBox(stayed))).toBe(0)
  })

  it("leaves a boss hit's and a fading one where they are", () => {
    const popups = [{ ...at(430, 225), hit: true }, { ...at(430, 225), leaving: true }]
    expect(clear(popups)).toEqual(popups)
  })
})
