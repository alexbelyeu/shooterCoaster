import { describe, expect, it } from 'vitest'
import { VOLCANO } from '../../volcanoGeometry'
import { magmaGlsl } from './magmaGlsl'

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** How blue `sulphur()` turns a seam at `height`, where the patches' noise is `noise`: the shader's own line, whose arithmetic is also JS. */
function fire(uFire: number, noise: number, height: number): number {
  const body = magmaGlsl.match(/vec3 sulphur\(vec3 e,float seam,vec3 w\)\{(.+)\}/)![1]
  const run = new Function('e', 'seam', 'w', 'uFire', 'mix', 'vec3', 'min', 'smoothstep', 'gnoise', body)
  return run(0, 1, { y: height }, uFire, (_from: number, _to: number, k: number) => k, () => 0, Math.min, smoothstep, () => noise)
}

describe('sulphur', () => {
  it('leaves every seam its own colour with no chain (#2661)', () => {
    for (let noise = -1; noise <= 1; noise += 0.05) {
      for (const height of [-50, 0, VOLCANO.height]) expect(fire(0, noise, height)).toBeCloseTo(0, 10)
    }
  })

  it('burns in patches on the plain at the first milestone, and up the cone at 100', () => {
    expect(fire(0.1, -0.5, 0)).toBeGreaterThan(0)
    expect(fire(0.1, 0.3, 0)).toBe(0)
    expect(fire(1, -0.3, VOLCANO.height)).toBeGreaterThan(0.9)
  })
})
