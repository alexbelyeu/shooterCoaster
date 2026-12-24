import { describe, expect, it } from 'vitest'
import { HIT_POPUP, TRICK_POPUP, hitPopupPlace, popupClimb, trickPopupPlace } from './hitPopupPlace'

/** Whether the popup's box, over its whole climb, touches the weak point's circle. */
function covers(p: { x: number; y: number }, x: number, y: number, r: number): boolean {
  const nearX = Math.min(Math.max(x, p.x), p.x + HIT_POPUP.width)
  const nearY = Math.min(Math.max(y, p.y - HIT_POPUP.rise), p.y + HIT_POPUP.height)
  return Math.hypot(nearX - x, nearY - y) < r
}

describe('hitPopupPlace', () => {
  it.each([
    ['mid-frame, on the right', 640, 360, 80, 1280],
    ['near the right edge, on the left', 1230, 360, 60, 1280],
    ['near the left edge', 10, 360, 60, 1280],
    ['wider than a phone leaves room beside, above it', 195, 500, 160, 390],
  ])('%s: in the frame and off the weak point', (_label, x, y, r, width) => {
    const p = hitPopupPlace(x, y, r, width)
    expect(p.x).toBeGreaterThanOrEqual(0)
    expect(p.x + HIT_POPUP.width).toBeLessThanOrEqual(width)
    expect(covers(p, x, y, r)).toBe(false)
  })
})

describe('popupClimb', () => {
  const board = { offsetWidth: 200, offsetTop: 14, offsetHeight: 56 }

  it('climbs its full rise where no board hangs', () => {
    expect(popupClimb({ screenX: 400, screenY: 90 }, 844, [])).toEqual({ startY: 90, endY: 30 })
    expect(popupClimb({ screenX: 600, screenY: 90 }, 844, [board])).toEqual({ startY: 90, endY: 30 })
    expect(popupClimb({ screenX: 250, screenY: 90, hit: true }, 844, [board])).toEqual({ startY: 90, endY: 30 })
  })

  it('stops under the lowest board it would cross', () => {
    const { startY, endY } = popupClimb({ screenX: 400, screenY: 90 }, 844, [board, { offsetWidth: 270, offsetTop: 12, offsetHeight: 53 }])
    expect(startY).toBe(90)
    expect(endY).toBeGreaterThan(70)
    expect(endY).toBeLessThan(90)
  })

  it('starts under the board when its target is behind it, never climbing down', () => {
    const { startY, endY } = popupClimb({ screenX: 400, screenY: 30 }, 844, [board])
    expect(startY).toBe(endY)
    expect(endY).toBeGreaterThan(70)
  })

  it('climbs on from above a card it would only cross further down', () => {
    const card = { offsetWidth: 270, offsetTop: 200, offsetHeight: 80 }
    expect(popupClimb({ screenX: 400, screenY: 120 }, 844, [card])).toEqual({ startY: 120, endY: 60 })
    expect(popupClimb({ screenX: 400, screenY: 240 }, 844, [card]).endY).toBeGreaterThan(280)
    // A trick's points would hang behind the card (#2459).
    expect(popupClimb({ screenX: 400, screenY: 150, trick: 30 }, 844, [card]).endY).toBeGreaterThan(280)
  })

  it('leaves one off the top of the screen where it is', () => {
    expect(popupClimb({ screenX: 400, screenY: -20 }, 844, [board])).toEqual({ startY: -20, endY: -80 })
  })
})

describe('trickPopupPlace', () => {
  it.each([[960, 540], [390, 844], [844, 390]])('keeps the call whole and clear of the head and foot of a %ix%i frame, whatever edge its target is at', (w, h) => {
    for (const x of [-10, 0, w / 2, w])
      for (const y of [-10, 0, h / 2, h]) {
        const { screenX, screenY } = trickPopupPlace(x, y, w, h)
        expect(screenX).toBeGreaterThanOrEqual(0)
        expect(screenX + TRICK_POPUP.width).toBeLessThanOrEqual(w)
        expect(screenY - HIT_POPUP.rise).toBeGreaterThanOrEqual(TRICK_POPUP.head)
        expect(screenY + TRICK_POPUP.height).toBeLessThanOrEqual(h - TRICK_POPUP.foot)
      }
  })

  it('centres it on a target in the open', () => {
    expect(trickPopupPlace(480, 200, 960, 540)).toEqual({ screenX: 480 - TRICK_POPUP.width / 2, screenY: 200 })
  })
})
