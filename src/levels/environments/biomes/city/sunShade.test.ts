import { describe, expect, it } from 'vitest'
import { SUNRISE } from '../../nightPreset'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { cityOf, streetTowers } from './cityLayout'
import { bakeSunShade, CAST, shadeAt, WALL_CLEAR } from './sunShade'
import { PART, wallsOf } from './towerMasses'

const tower = { x: 0, z: 0, w: 100, d: 100, top: 400 / CAST }
const far = { x: -2000, z: 1000, w: 100, d: 100, top: 200 }

describe("the towers' shadows at sunrise (#2769)", () => {
  const sun = SUNRISE.sunDirection
  const shade = bakeSunShade([tower, far], sun)
  /** Two texels' worth of rounding. */
  const near = 10

  it('fall away from the sun, lower the further they reach', () => {
    const drop = sun[1] / sun[0]
    expect(shadeAt(shade, 0, 0)).toBeCloseTo(400, -1)
    for (const back of [200, 600, 1200]) {
      const at = shadeAt(shade, -50 - back, (sun[2] / sun[0]) * -back)
      expect(Math.abs(at - (400 - back * drop)), `${back} behind`).toBeLessThan(near)
    }
    expect(shadeAt(shade, -50 - 400 / drop - 60, 0)).toBe(0)
  })

  it('leave the sunward side and the street beside them lit', () => {
    expect(shadeAt(shade, 90, 0)).toBe(0)
    expect(shadeAt(shade, -300, 90)).toBe(0)
  })

  it('are drawn fine enough for level 7 that a wall reads clear of its own tower (#2832)', () => {
    const city = cityOf(buildArcTable(createTrackCurve(shippedLevel('level7').track)))
    const walls = streetTowers(city).map(wallsOf)
    const { data, span } = bakeSunShade(walls.flat(), sun)
    const texel = (2 * span) / Math.sqrt(data.length)
    const sunward = (m: { x: number; w: number }) => m.x + m.w / 2
    for (const masses of walls) {
      const foot = masses.find((m) => m.y === 0 && m.look < PART.trim)!
      expect(sunward(foot) + WALL_CLEAR - Math.max(...masses.map(sunward))).toBeGreaterThanOrEqual(1.5 * texel)
    }
  })
})
