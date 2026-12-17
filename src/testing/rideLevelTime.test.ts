import { describe, expect, it } from 'vitest'
import { rideLevelTime } from './rideLevelTime'

describe('rideLevelTime', () => {
  it('reads a fractional stop the whole-second probe cannot show (#1203)', () => {
    // The timer held at 24.7: the store last wrote timeRemaining as the second turned, at 24.0.
    expect(rideLevelTime(24.0, 24.7)).toBe(24.7)
  })
  it('is null until the level reports', () => {
    expect(rideLevelTime(null, 12)).toBeNull()
    expect(rideLevelTime(undefined, 12)).toBeNull()
  })
  it("ignores a previous level's timer left in the exact clock", () => {
    expect(rideLevelTime(0, 52.3)).toBe(0)
    expect(rideLevelTime(5, 4.9)).toBe(5)
  })
})
