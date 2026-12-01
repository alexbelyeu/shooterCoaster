import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createLawnTerrainMaterial, grassMean, grassTexels, LAWN_TONE_MAX, lawnTone, lawnToneGain } from './grass'

const texels = grassTexels(512)
const mean = grassMean(texels)
const gain = lawnToneGain(texels, mean)
const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b

/** Per-channel min / max of the lawn's tone over the texels, and its luminance's mean and spread. */
function toneRange() {
  const c = new THREE.Color()
  const lo = [Infinity, Infinity, Infinity]
  const hi = [0, 0, 0]
  let sum = 0
  let sumSq = 0
  let n = 0
  for (let o = 0; o < texels.length; o += 4 * 7) {
    c.setRGB(texels[o] / 255, texels[o + 1] / 255, texels[o + 2] / 255, THREE.SRGBColorSpace)
    const tone = [lawnTone(c.r / mean.r) * gain, lawnTone(c.g / mean.g) * gain, lawnTone(c.b / mean.b) * gain]
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], tone[i])
      hi[i] = Math.max(hi[i], tone[i])
    }
    const l = luma(tone[0], tone[1], tone[2])
    sum += l
    sumSq += l * l
    n++
  }
  const lumaMean = sum / n
  return { lo, hi, lumaMean, lumaSd: Math.sqrt(sumSq / n - lumaMean * lumaMean) }
}

describe('the lawn tone (#1278)', () => {
  const { lo, hi, lumaMean, lumaSd } = toneRange()

  it('keeps the darkest swathes a dark green, never black or negative, in every channel', () => {
    // The linear stretch it replaced reached r -0.60, g -0.14, b -0.21 at contrast 2.4 and drew black blotches.
    // Shipped: r 0.20, g 0.27, b 0.26. Red falls furthest, so the dark swathes lean green rather than flipping hue.
    expect(Math.min(...lo)).toBeGreaterThan(0.15)
    expect(lo[1]).toBeGreaterThan(lo[0])
  })

  it('caps the dry patches so their red cannot run to a brown blotch', () => {
    expect(Math.max(...hi)).toBeLessThanOrEqual(LAWN_TONE_MAX * gain + 1e-9)
  })

  it('leaves the lawn as bright overall as its ramp colour, with patches stronger than the title strength', () => {
    expect(lumaMean).toBeCloseTo(1, 6)
    // A linear stretch of 1.5, the title's strength, spreads the luminance 0.43: too faint under level 1's grade.
    expect(lumaSd).toBeGreaterThan(0.5)
  })

  it('compiles the same power curve the tests pin, not a linear stretch', () => {
    const material = createLawnTerrainMaterial()
    const shader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: '#include <common>\n#include <begin_vertex>',
      fragmentShader: '#include <common>\n#include <color_fragment>',
    }
    material.onBeforeCompile(shader as never, null as never)
    expect(shader.fragmentShader).toMatch(/min\(pow\(texture2D\(uLawn/)
    expect(shader.uniforms.uLawnGain.value).toBe(gain)
    material.dispose()
  })
})
