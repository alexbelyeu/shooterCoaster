import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createLawnTerrainMaterial, grassMean, grassTexels, LAWN_TONE_MAX, lawnTone } from './grass'

const texels = grassTexels(512)
const mean = grassMean(texels)
const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b

/** Per-channel min / max of the lawn's tone over the texels, and its luminance's mean and spread. */
function toneRange(tone: (ratio: number) => number) {
  const c = new THREE.Color()
  const lo = [Infinity, Infinity, Infinity]
  const hi = [0, 0, 0]
  let sum = 0
  let sumSq = 0
  let n = 0
  for (let o = 0; o < texels.length; o += 4 * 7) {
    c.setRGB(texels[o] / 255, texels[o + 1] / 255, texels[o + 2] / 255, THREE.SRGBColorSpace)
    const t = [tone(c.r / mean.r), tone(c.g / mean.g), tone(c.b / mean.b)]
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], t[i])
      hi[i] = Math.max(hi[i], t[i])
    }
    const l = luma(t[0], t[1], t[2])
    sum += l
    sumSq += l * l
    n++
  }
  const lumaMean = sum / n
  return { lo, hi, lumaMean, lumaSd: Math.sqrt(sumSq / n - lumaMean * lumaMean) }
}

describe('the lawn tone (#1278)', () => {
  const shipped = toneRange(lawnTone)
  const texture = toneRange((ratio) => ratio)
  // The title's strength, a linear stretch of 1.5: its patches barely read under level 1's grade.
  const title = toneRange((ratio) => 1 + (ratio - 1) * 1.5)

  it('keeps the darkest swathes a dark green, never black or negative, in every channel', () => {
    // A linear stretch of 2.4 reached r -0.60, g -0.14, b -0.21 and drew black blotches.
    for (let i = 0; i < 3; i++) expect(shipped.lo[i]).toBeCloseTo(texture.lo[i], 9)
    expect(Math.min(...shipped.lo)).toBeGreaterThan(0.25)
    expect(shipped.lo[1]).toBeGreaterThan(shipped.lo[0])
  })

  it('caps the dry patches so their red cannot run to a brown blotch', () => {
    expect(Math.max(...shipped.hi)).toBeLessThanOrEqual(LAWN_TONE_MAX)
    expect(shipped.hi[0]).toBeLessThan(title.hi[0])
  })

  it('spreads the patches wider than the title strength without washing the lawn out', () => {
    expect(shipped.lumaSd).toBeGreaterThan(title.lumaSd * 1.15)
    expect(shipped.lumaMean).toBeLessThan(1.3)
  })

  it('compiles the same curve the tests pin, not a linear stretch below the mean', () => {
    const material = createLawnTerrainMaterial()
    const shader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: '#include <common>\n#include <begin_vertex>',
      fragmentShader: '#include <common>\n#include <color_fragment>',
    }
    material.onBeforeCompile(shader as never, null as never)
    expect(shader.fragmentShader).toMatch(/max\(ratio, 1\.0 \+ \(ratio - 1\.0\) \* [\d.]+\)/)
    material.dispose()
  })
})
