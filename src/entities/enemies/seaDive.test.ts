import { describe, expect, it } from 'vitest'
import { SEA_DIVE, diveProgress, divingY, fleeSeenAt, swimDepthY } from './seaDive.hot'

const STAY = 5

describe('sea dive (#1059)', () => {
  it('waits while the rider has not seen it, then stays its time', () => {
    expect(diveProgress(-1, STAY)).toBe(0)
    expect(diveProgress(0, STAY)).toBe(0)
    expect(diveProgress(STAY, STAY)).toBe(0)
  })

  it('dives under in diveS once its stay is up, and is gone', () => {
    expect(diveProgress(STAY + SEA_DIVE.diveS / 2, STAY)).toBeCloseTo(0.5)
    expect(diveProgress(STAY + SEA_DIVE.diveS * 1.01, STAY)).toBeGreaterThanOrEqual(1)
  })

  it('dives from where it is, never jumping up to the surface line (#1374)', () => {
    // Bobbing at the surface: it follows the dive's line from the start.
    expect(divingY(6, 6, 0.1)).toBeCloseTo(6 - 0.1 * SEA_DIVE.depth)
    // Hit while sunk 20 below its surface, it starts a fresh dive: it holds, then sinks once the line passes under it.
    expect(divingY(-14, 6, 0.1)).toBe(-14)
    expect(divingY(-14, 6, 0.5)).toBeCloseTo(6 - 0.5 * SEA_DIVE.depth)
  })

  it('dives at once when the boss falls, unseen or staying, and keeps a dive already under way (#1466)', () => {
    expect(diveProgress(10 - fleeSeenAt(-1, 10, STAY), STAY)).toBe(0)
    expect(diveProgress(10 + SEA_DIVE.diveS / 2 - fleeSeenAt(-1, 10, STAY), STAY)).toBeCloseTo(0.5)
    expect(fleeSeenAt(8, 10, STAY)).toBe(10 - STAY)
    expect(fleeSeenAt(4, 10, STAY)).toBe(4)
  })
})


describe('swimDepthY (#2171)', () => {
  it('holds the surface while the rider is above the sea and eases down to its eye in the glass tunnel', () => {
    expect(swimDepthY(2, 30, 2, 0, 0.1)).toBe(2)
    const step = swimDepthY(2, -18, 2, 0, 0.1)
    expect(step).toBeLessThan(2)
    expect(step).toBeGreaterThan(-18)
    let y = 2
    for (let i = 0; i < 60; i++) y = swimDepthY(y, -18, 2, 0, 0.1)
    expect(y).toBeCloseTo(-18, 0)
  })

  it('never overshoots on a long frame', () => {
    expect(swimDepthY(2, -18, 2, 0, 5)).toBe(-18)
    expect(swimDepthY(-18, 30, 2, 0, 5)).toBe(2)
  })
})
