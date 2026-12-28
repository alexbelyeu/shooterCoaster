import { describe, expect, it } from 'vitest'
import { HIT_POPUP, KILL_POPUP, POPUP_ROOM, SIGN_POPUP, boardBox, clearOfBoards, grown, hitPopupPlace, overlap, popupClimb, popupBox, placedBox, popupPlace, type Box, type PlacedPopup, type PopupSize } from './hitPopupPlace'

/** Whether the popup's box, over its whole climb, touches the weak point's circle. */
function covers(p: { x: number; y: number }, x: number, y: number, r: number): boolean {
  const nearX = Math.min(Math.max(x, p.x), p.x + HIT_POPUP.width)
  const nearY = Math.min(Math.max(y, p.y - HIT_POPUP.rise), p.y + HIT_POPUP.height)
  return Math.hypot(nearX - x, nearY - y) < r
}

// The hint rectangles below mirror `.hud-showstopper-hint`; `hudCallProblems` (e2e/showstopperHud.mjs) is the real-layout check.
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
    expect(popupClimb(400, 90, 844, [])).toEqual({ startY: 90, endY: 30 })
    expect(popupClimb(600, 90, 844, [board])).toEqual({ startY: 90, endY: 30 })
    expect(popupClimb(250, 90, 844, [board])).toEqual({ startY: 90, endY: 30 })
  })

  it('stops under the lowest board it would cross', () => {
    const { startY, endY } = popupClimb(400, 90, 844, [board, { offsetWidth: 270, offsetTop: 12, offsetHeight: 53 }])
    expect(startY).toBe(90)
    expect(endY).toBeGreaterThan(70)
    expect(endY).toBeLessThan(90)
  })

  it('starts under the board when its target is behind it, never climbing down', () => {
    const { startY, endY } = popupClimb(400, 30, 844, [board])
    expect(startY).toBe(endY)
    expect(endY).toBeGreaterThan(70)
  })

  it('climbs on from above a card it would only cross further down', () => {
    const card = { offsetWidth: 270, offsetTop: 200, offsetHeight: 80 }
    expect(popupClimb(400, 120, 844, [card])).toEqual({ startY: 120, endY: 60 })
    expect(popupClimb(400, 240, 844, [card]).endY).toBeGreaterThan(280)
  })

  it('leaves one off the top of the screen where it is', () => {
    expect(popupClimb(400, -20, 844, [board])).toEqual({ startY: -20, endY: -80 })
  })
})

describe('popupPlace', () => {
  /** The crosshair at (`x`, `y`) with its own width round it: a mouse's, or a finger's (bigger, 40 px above it). */
  const crosshair = (x: number, y: number, touch: boolean): Box => {
    const half = touch ? 30 : 24
    return grown({ x: x - half, y: y - half - (touch ? 40 : 0), w: 2 * half, h: 2 * half }, 2 * half)
  }

  /** The frames, and where the Showstopper's how-to line hangs in each (`.hud-showstopper-hint`, at its largest). */
  const frames: [w: number, h: number, touch: boolean, hint: Box][] = [
    [960, 540, false, { x: 650, y: 310, w: 291, h: 78 }],
    [1440, 900, false, { x: 890, y: 670, w: 291, h: 78 }],
    [390, 844, true, { x: 162, y: 539, w: 212, h: 61 }],
    [844, 390, true, { x: 617, y: 181, w: 212, h: 61 }],
  ]

  it.each(
    Object.entries({ kill: KILL_POPUP, sign: SIGN_POPUP }).flatMap(([name, size]) => frames.map((f) => [name, ...f, size] as const)),
  )('a %s at %ix%i: whole, between the head and the foot, off the crosshair and the how-to line, wherever the target is', (_name, w, h, touch, hint, size) => {
    for (let x = -10; x <= w + 10; x += 20)
      for (let y = -10; y <= h + 10; y += 20) {
        const keepOut = [crosshair(x, y, touch), hint]
        const { screenX, startY, endY } = popupPlace(size, x, y, w, h, keepOut)
        expect(screenX).toBeGreaterThanOrEqual(0)
        expect(screenX + size.width).toBeLessThanOrEqual(w)
        expect(endY).toBeGreaterThanOrEqual(POPUP_ROOM.head)
        expect(startY + size.height).toBeLessThanOrEqual(h - POPUP_ROOM.foot)
        for (const b of keepOut) expect(overlap(popupBox(size, screenX, startY), b), `target at ${x}, ${y}`).toBe(0)
      }
  })

  it('finds room off the crosshair on the smallest phone', () => {
    for (let y = 0; y <= 640; y += 4) {
      const aim = crosshair(180, y, true)
      const { screenX, startY } = popupPlace(SIGN_POPUP, 180, y, 360, 640, [aim])
      expect(overlap(popupBox(SIGN_POPUP, screenX, startY), aim), `aim at ${y}`).toBe(0)
    }
  })

  it('stays off a crosshair between pixels by more than the browser rounds a transform (#2549)', () => {
    for (let i = 1; i < 100; i++) {
      const x = 60 + ((i * 0.618) % 1)
      const y = 483 + ((i * 0.414) % 1)
      const aim = crosshair(x, y, true)
      const { screenX, startY } = popupPlace(SIGN_POPUP, x, y - 40, 390, 844, [aim])
      expect(overlap(popupBox(SIGN_POPUP, screenX, startY), grown(aim, 1e-4)), `aim at ${x}, ${y}`).toBe(0)
    }
  })

  it('leaves the target in sight when the crosshair is elsewhere, and stays by it', () => {
    const { screenX, startY } = popupPlace(SIGN_POPUP, 700, 200, 960, 540, [crosshair(480, 270, false)])
    expect(overlap(popupBox(SIGN_POPUP, screenX, startY), { x: 690, y: 190, w: 20, h: 20 })).toBe(0)
    expect(Math.hypot(screenX + SIGN_POPUP.width / 2 - 700, startY + SIGN_POPUP.height / 2 - 200)).toBeLessThan(200)
  })

  it('six kills on one spot all stay readable: none over another or the crosshair', () => {
    const aim = crosshair(195, 422, true)
    const placed: Box[] = []
    for (let i = 0; i < 6; i++) {
      const { screenX, startY } = popupPlace(KILL_POPUP, 195, 422, 390, 844, [aim], placed)
      const box = popupBox(KILL_POPUP, screenX, startY)
      for (const b of [aim, ...placed]) expect(overlap(box, b), `kill ${i}`).toBe(0)
      placed.push(box)
    }
  })

  it.each([
    ['six plain prizes', Array.from({ length: 6 }, () => KILL_POPUP)],
    ["four and the encore's last", [KILL_POPUP, KILL_POPUP, KILL_POPUP, KILL_POPUP, SIGN_POPUP]],
  ])('a burst on one spot of a landscape phone all stays readable: %s', (_label, sizes) => {
    const keepOut = [crosshair(422, 195, true), { x: 617, y: 181, w: 212, h: 61 }]
    const placed: Box[] = []
    for (const size of sizes) {
      const { screenX, startY } = popupPlace(size, 422, 195, 844, 390, keepOut, placed)
      const box = popupBox(size, screenX, startY)
      for (const b of [...keepOut, ...placed]) expect(overlap(box, b), `popup ${placed.length}`).toBe(0)
      placed.push(box)
    }
  })

  it('hangs clear of a wave card', () => {
    const card = boardBox({ offsetWidth: 270, offsetTop: 200, offsetHeight: 80 }, 390)
    const { screenX, startY } = popupPlace(SIGN_POPUP, 195, 240, 390, 844, [], [card])
    expect(overlap(popupBox(SIGN_POPUP, screenX, startY), card)).toBe(0)
  })

  it('goes behind a card before it covers the crosshair or the how-to line', () => {
    const keepOut = [{ x: 123, y: 350, w: 144, h: 144 }, { x: 162, y: 539, w: 212, h: 61 }]
    const card = boardBox({ offsetWidth: 270, offsetTop: 200, offsetHeight: 80 }, 390)
    const { screenX, startY } = popupPlace(SIGN_POPUP, 195, 240, 390, 844, keepOut, [card])
    for (const b of keepOut) expect(overlap(popupBox(SIGN_POPUP, screenX, startY), b)).toBe(0)
  })
})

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
