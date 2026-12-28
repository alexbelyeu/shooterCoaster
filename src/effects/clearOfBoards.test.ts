import { describe, expect, it } from 'vitest'
import { clearOfBoards, climbClearOf, offSigns, placedBox, type PlacedPopup } from './clearOfBoards'
import { HIT_POPUP, KILL_POPUP, POPUP_ROOM, SIGN_POPUP, boardBox, grown, overlap, popupPlace, type Box, type PopupSize } from './hitPopupPlace'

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

/** Each frame's signs as laid out (`.hud-combo-call`, `.hud-frenzy`, `.hud-combo`, `.hud-showstopper-hint`); `hudCallProblems` is the real-layout check. */
const FRAMES: [w: number, h: number, signs: Box[]][] = [
  [960, 540, [[380, 350, 200, 28], [345, 330, 270, 60], [400, 404, 160, 64], [650, 310, 291, 78]]],
  [1280, 720, [[540, 530, 200, 28], [505, 510, 270, 60], [560, 584, 160, 64], [810, 490, 291, 78]]],
  [390, 844, [[125, 710, 140, 20], [60, 622, 270, 60], [135, 764, 120, 64], [162, 539, 212, 61]]],
  [844, 390, [[322, 200, 200, 28], [287, 12, 270, 60], [362, 254, 120, 64], [617, 181, 212, 61]]],
].map(([w, h, boxes]) => [w, h, (boxes as number[][]).map(([x, y, bw, bh]) => grown({ x, y, w: bw, h: bh }, 12))] as [number, number, Box[]])

describe.each(FRAMES)('the signs at %ix%i (#2941)', (w, h, signs) => {
  const centre = (b: Box) => [b.x + b.w / 2, b.y + b.h / 2] as const
  const aim = grown({ x: w / 2, y: h / 2, w: 0, h: 0 }, 72)
  const expectClear = (p: PlacedPopup) => {
    for (const sign of signs) expect(overlap(placedBox(p), sign)).toBe(0)
  }

  it('new points never start over one', () => {
    for (const [x, y] of signs.map(centre)) {
      for (const size of [KILL_POPUP, SIGN_POPUP]) expectClear({ size, ...popupPlace(size, x, y, w, h, [aim, ...signs]) })
      expectClear({ size: HIT_POPUP, ...climbClearOf({ startY: y, endY: y - HIT_POPUP.rise }, x, w, h, signs) })
    }
  })

  it('points already up move clear of one that appears, or go', () => {
    const up = signs.flatMap((sign) => [KILL_POPUP, SIGN_POPUP].map((size): PlacedPopup => {
      const [x, y] = centre(sign)
      return { size, screenX: x - size.width / 2, startY: y, endY: y - POPUP_ROOM.rise }
    }))
    const after = clearOfBoards(up, w, h, [aim], [], signs)
    expect(after.length).toBeGreaterThan(0)
    after.forEach(expectClear)
    const stuck = up.flatMap((p) => [{ ...p, hit: true }, { ...p, leaving: true }])
    expect(clearOfBoards(stuck, w, h, [aim], [], signs)).toEqual([])
  })
})

it('leaves a boss hit clear of the signs on its own climb', () => {
  expect(climbClearOf({ startY: 200, endY: 140 }, 100, 960, 540, FRAMES[0][2])).toEqual({ screenX: 100, startY: 200, endY: 140 })
})

it('drops points where the signs leave no room', () => {
  const everywhere = { x: 0, y: 0, w: 960, h: 540 }
  expect(offSigns([{ size: KILL_POPUP, screenX: 100, startY: 200, endY: 188 }], [everywhere])).toEqual([])
})
