import { describe, expect, it } from 'vitest'
import { HIT_POPUP, hitPopupPlace } from './hitPopupPlace'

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
