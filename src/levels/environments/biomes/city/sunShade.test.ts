import { describe, expect, it } from 'vitest'
import { SUNRISE } from '../../nightPreset'
import { bakeSunShade, CAST, shadeAt } from './sunShade'

const tower = { x: 0, z: 0, w: 100, d: 100, h: 400 / CAST }
const far = { x: -2000, z: 1000, w: 100, d: 100, h: 200 }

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
})
