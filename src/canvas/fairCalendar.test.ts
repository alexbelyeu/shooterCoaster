import { afterEach, describe, expect, it } from 'vitest'
import { dressingFor } from './fairCalendar'

const at = (y: number, m: number, d: number, h = 12, min = 0) => dressingFor(new Date(y, m - 1, d, h, min))

describe('dressingFor', () => {
  const zone = process.env.TZ
  afterEach(() => {
    if (zone === undefined) delete process.env.TZ
    else process.env.TZ = zone
  })

  it('lights the fireworks from the first minute of 31 December to the last of 1 January', () => {
    expect(at(2026, 12, 30, 23, 59)).toBeNull()
    const eve = at(2026, 12, 31, 0, 0)
    expect(eve?.fireworks).toBe(true)
    expect(at(2026, 12, 31, 23, 59)).toBe(eve)
    expect(at(2027, 1, 1, 0, 0)).toBe(eve)
    expect(at(2027, 1, 1, 23, 59)).toBe(eve)
    expect(at(2027, 1, 2, 0, 0)).toBeNull()
  })

  it.each([
    [[2, 12], [2, 14]],
    [[3, 20], [3, 22]],
    [[10, 29], [10, 31]],
    [[12, 20], [12, 26]],
  ])('dresses the park from %j to %j and not a minute more', ([m, first], [, last]) => {
    expect(at(2027, m, first - 1, 23, 59)).toBeNull()
    const dressing = at(2027, m, first, 0, 0)
    expect(dressing).not.toBeNull()
    expect(at(2027, m, last, 23, 59)).toBe(dressing)
    expect(at(2027, m, last + 1, 0, 0)).toBeNull()
  })

  it('leaves all but 18 days of a leap year ordinary, with five lines short enough for a phone', () => {
    const dressed = Array.from({ length: 366 }, (_, i) => at(2028, 1, 1 + i)).filter((d) => d !== null)
    expect(dressed).toHaveLength(18)
    const lines = [...new Set(dressed.map((d) => d.line))]
    expect(lines).toHaveLength(5)
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(36)
  })

  it("goes by the player's own clock, not UTC", () => {
    const newYearInAuckland = new Date('2026-12-30T11:30:00Z')
    process.env.TZ = 'Pacific/Auckland'
    expect(dressingFor(newYearInAuckland)?.fireworks).toBe(true)
    process.env.TZ = 'America/Los_Angeles'
    expect(dressingFor(newYearInAuckland)).toBeNull()
    expect(dressingFor(new Date('2027-01-02T07:30:00Z'))?.fireworks).toBe(true)
  })
})
