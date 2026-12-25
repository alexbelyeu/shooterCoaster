import { describe, expect, it } from 'vitest'
import { BEAT_RATE, TELL, beatAt, tellAt, turnToward } from './mantaGlide.hot'
import { MANTA_GEO } from './skyEnemyAssets'

describe('sky manta motion (#1344)', () => {
  it('rears once a period, smoothly, and glides the rest of it', () => {
    const samples: number[] = []
    for (let t = 0; t < TELL.period * 3; t += 0.01) samples.push(tellAt(t, 0.2))
    const share = samples.filter((v) => v > 0).length / samples.length
    expect(share).toBeGreaterThan(TELL.show / TELL.period - 0.02)
    expect(share).toBeLessThan(TELL.show / TELL.period + 0.02)
    expect(Math.max(...samples)).toBeGreaterThan(0.99)
    expect(Math.min(...samples)).toBe(0)
    // Its peak is halfway through the rear, and a negative time (a phase before the clock) still lands in the period.
    expect(tellAt(TELL.show / 2, 0)).toBeCloseTo(1)
    expect(tellAt(-TELL.period + TELL.show / 2, 0)).toBeCloseTo(1)
  })

  it('beats once every 1 / rate seconds, from its own phase', () => {
    expect(beatAt(1 / BEAT_RATE + 0.3, 0.7) - beatAt(0.3, 0.7)).toBeCloseTo(2 * Math.PI)
    expect(beatAt(0, 0.25)).toBeCloseTo(Math.PI / 2)
  })

  it('turns the short way round', () => {
    expect(turnToward(3, -3, 1)).toBeCloseTo(3 + (2 * Math.PI - 6))
    expect(turnToward(0, 1, 0.5)).toBeCloseTo(0.5)
    expect(turnToward(0.4, 0.4 + 2 * Math.PI, 1)).toBeCloseTo(0.4)
  })
})

describe('sky manta model (#2628)', () => {
  it('stays within its 400 triangles, wings as wide as its hit sphere expects', () => {
    MANTA_GEO.computeBoundingBox()
    expect(MANTA_GEO.attributes.position.count / 3).toBeLessThanOrEqual(400)
    expect(MANTA_GEO.boundingBox!.max.x).toBeCloseTo(7.15)
    expect(MANTA_GEO.boundingBox!.min.x).toBeCloseTo(-7.15)
  })
})
