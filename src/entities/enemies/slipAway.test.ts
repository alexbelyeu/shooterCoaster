import { describe, expect, it } from 'vitest'
import { CROW_FLEE, DRONE_FLEE, SAND_BURROW, SNOW_SINK, STREET_DROP, TOUCAN_FLEE, SKUA_FLEE, KITE_FLEE, PUFF_FLEE, scatterSeenAt, slipStep, type SlipClock, slipOffset, slipped } from './slipAway.hot'
import { MAT_DIVE } from './ratMotion.hot'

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
    for (const s of [SAND_BURROW, TOUCAN_FLEE, SKUA_FLEE]) expect(scatterSeenAt(s, -1, 50, true)).toBe(-1)
    // Level 4's snowmen go with the Yeti (#2512)
    expect(scatterSeenAt(SNOW_SINK, -1, 50, true)).toBe(50 - SNOW_SINK.linger)
  })
})

describe('level 6\'s crash-pad rats get their own dive window once flipped (#1552)', () => {
  const { linger, goS } = MAT_DIVE
  /** Steps a clock in rider sight every 0.1 s from `from` to `to`, returning what the last step gave. */
  const ride = (c: SlipClock, from: number, to: number): number => {
    let out = 0
    for (let t = from; t <= to + 1e-9; t += 0.1) out = slipStep(MAT_DIVE, c, t, true, false, false)
    return out
  }

  it('a rat seen at 0 and flipped at 4 s still has its whole MAT_DIVE once it lands', () => {
    const sit: SlipClock = { seenAt: -1, lastAt: 0 }
    expect(ride(sit, 0, 4)).toBe(0)
    const landed = 4 + 2.3 // the longest flight
    const run: SlipClock = { seenAt: -1, lastAt: 0 }
    expect(ride(run, landed, landed + linger - 0.1)).toBe(0)
    expect(slipStep(MAT_DIVE, run, landed + linger + goS / 2, true, false, false)).toBeGreaterThan(0)
    expect(slipStep(MAT_DIVE, run, landed + linger + goS, true, false, false)).toBe(-1)
    // One clock through sit, flight and run (the bug) would have it gone the frame it lands.
    expect(slipStep(MAT_DIVE, sit, landed, true, false, false)).toBe(-1)
  })

  it('a rat sat on a pad no one opens still slips away at linger + goS', () => {
    const sit: SlipClock = { seenAt: -1, lastAt: 0 }
    expect(ride(sit, 0, linger + goS - 0.1)).toBeGreaterThanOrEqual(0)
    expect(slipStep(MAT_DIVE, sit, linger + goS, true, false, false)).toBe(-1)
  })

  it('a clock starts only once the rider has it in sight, and stops while held', () => {
    const c: SlipClock = { seenAt: -1, lastAt: 0 }
    expect(slipStep(MAT_DIVE, c, 3, false, false, false)).toBe(0)
    expect(c.seenAt).toBe(-1)
    slipStep(MAT_DIVE, c, 3, true, false, false)
    slipStep(MAT_DIVE, c, 4, true, false, true)
    expect(slipStep(MAT_DIVE, c, 4 + linger + goS - 0.01, true, false, false)).toBeGreaterThanOrEqual(0)
    expect(slipStep(MAT_DIVE, c, 4 + linger + goS, true, false, false)).toBe(-1)
  })
})
