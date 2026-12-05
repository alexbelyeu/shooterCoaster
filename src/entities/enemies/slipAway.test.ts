import { describe, expect, it } from 'vitest'
import { CROW_FLEE, DRONE_FLEE, SAND_BURROW, SNOW_SINK, STREET_DROP, TOUCAN_FLEE, SKUA_FLEE, KITE_FLEE, PUFF_FLEE, scatterSeenAt, slipOffset, slipped } from './slipAway.hot'

describe('enemies slip away once seen (#1059)', () => {
  it.each([['snow', SNOW_SINK], ['sand', SAND_BURROW], ['crow', CROW_FLEE], ['toucan', TOUCAN_FLEE], ['skua', SKUA_FLEE], ['kite', KITE_FLEE], ['puff', PUFF_FLEE], ['drone', DRONE_FLEE], ['bot', STREET_DROP]] as const)(
    '%s: stays while it lingers, then goes its whole distance and is gone, unscored',
    (_, s) => {
      const { linger, goS, distance } = s
      expect(slipOffset(s, 0)).toBe(0)
      expect(slipOffset(s, linger)).toBe(0)
      expect(slipOffset(s, linger + goS / 2)).toBeGreaterThan(0)
      expect(slipOffset(s, linger + goS / 2)).toBeLessThan(distance / 2)
      expect(slipOffset(s, linger + goS)).toBeCloseTo(distance)
      expect(slipped(s, linger + goS - 0.01)).toBe(false)
      expect(slipped(s, linger + goS)).toBe(true)
    },
  )
})

describe('level 2\'s crows scatter when the boss falls (#1365)', () => {
  it('starts a crow going at once, seen or not, and leaves the rest alone', () => {
    expect(scatterSeenAt(CROW_FLEE, -1, 50, false)).toBe(-1)
    expect(scatterSeenAt(CROW_FLEE, -1, 50, true)).toBe(50 - CROW_FLEE.linger)
    expect(scatterSeenAt(CROW_FLEE, 49.5, 50, true)).toBe(50 - CROW_FLEE.linger)
    expect(scatterSeenAt(CROW_FLEE, 40, 50, true)).toBe(40)
    expect(slipped(CROW_FLEE, 50 + CROW_FLEE.goS - scatterSeenAt(CROW_FLEE, -1, 50, true))).toBe(true)
    for (const s of [SAND_BURROW, SNOW_SINK, TOUCAN_FLEE, SKUA_FLEE]) expect(scatterSeenAt(s, -1, 50, true)).toBe(-1)
  })
})
