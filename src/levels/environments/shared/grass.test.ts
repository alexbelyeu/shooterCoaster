import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { ATMOSPHERES } from '../atmosphere'
import { NIGHT_ATMOSPHERES } from '../nightPreset'
import { grassMean, grassTexels } from './grass'
import {
  createLawnTerrainMaterial,
  LAWN_MID_FADE,
  LAWN_MID_STRENGTH,
  LAWN_NEAR_FADE,
  LAWN_NEAR_STRENGTH,
  LAWN_TONE_MAX,
  lawnDetailFade,
  lawnGrain,
  lawnTone,
} from './lawn'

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

  it('keeps the darkest swathes from lying across the hills as smears, in every channel (#2861)', () => {
    for (let i = 0; i < 3; i++) expect(shipped.lo[i]).toBeGreaterThan(texture.lo[i])
    expect(Math.min(...shipped.lo)).toBeGreaterThan(0.7)
    expect(shipped.lo[1]).toBeGreaterThan(shipped.lo[0])
  })

  it('caps the dry patches so their red cannot run to a brown blotch', () => {
    expect(Math.max(...shipped.hi)).toBeLessThanOrEqual(LAWN_TONE_MAX)
    expect(shipped.hi[0]).toBeLessThan(title.hi[0])
  })

  it('spreads the patches wider than the title strength without washing the lawn out', () => {
    expect(shipped.lumaSd).toBeGreaterThan(title.lumaSd)
    expect(shipped.lumaMean).toBeLessThan(1.3)
  })

  it('compiles the same curve the tests pin, held in below the mean', () => {
    expect(compiledLawn().fragmentShader).toMatch(/1\.0 \+ max\(\(ratio - 1\.0\) \* 0\.4\d*, \(ratio - 1\.0\) \* 3\.0+\)/)
  })
})

function compiledLawn() {
  const material = createLawnTerrainMaterial()
  const shader = {
    uniforms: {} as Record<string, { value: unknown }>,
    vertexShader: '#include <common>\n#include <begin_vertex>',
    fragmentShader: '#include <common>\n#include <color_fragment>\n#include <lights_fragment_end>',
  }
  material.onBeforeCompile(shader as never, null as never)
  const flatShading = material.flatShading
  material.dispose()
  return { ...shader, flatShading }
}

describe('the lawn is sunny by day and moonlit by night (#2327)', () => {
  const brightness = (atmosphere: Parameters<typeof createLawnTerrainMaterial>[0]) => {
    const material = createLawnTerrainMaterial(atmosphere)
    material.dispose()
    return material.color.g
  }

  it('darkens the Night Ride\'s lawn alone', () => {
    expect(brightness(ATMOSPHERES.themePark)).toBe(1)
    expect(brightness(NIGHT_ATMOSPHERES.themePark)).toBeLessThan(0.5)
  })

  it('lifts the sky light on the day lawn', () => {
    expect(compiledLawn().fragmentShader).toContain('reflectedLight.indirectDiffuse *=')
  })
})

describe('the lawn reads as turf, not facets (#1738)', () => {
  it('shades the lawn smoothly, so slopes are not one lit facet per triangle', () => {
    expect(compiledLawn().flatShading).toBe(false)
  })

  it('shows the blade grain under the rider and fades it out before far terrain can shimmer', () => {
    expect(lawnDetailFade(8, LAWN_NEAR_FADE)).toBe(1)
    expect(lawnDetailFade(LAWN_NEAR_FADE[1], LAWN_NEAR_FADE)).toBe(0)
    expect(lawnDetailFade(500, LAWN_NEAR_FADE)).toBe(0)
    expect(lawnDetailFade(LAWN_MID_FADE[1], LAWN_MID_FADE)).toBe(0)
    let last = 1
    for (let d = 0; d <= LAWN_MID_FADE[1]; d += 10) {
      const fade = lawnDetailFade(d, LAWN_MID_FADE)
      expect(fade).toBeLessThanOrEqual(last)
      last = fade
    }
    expect(LAWN_NEAR_FADE[1]).toBeLessThan(LAWN_MID_FADE[0])
  })

  it('adds close-range variation without making the lawn darker or lighter overall', () => {
    let sum = 0
    let sumSq = 0
    let n = 0
    let lo = Infinity
    const c = new THREE.Color()
    const meanLuma = luma(mean.r, mean.g, mean.b)
    for (let o = 0; o < texels.length; o += 4 * 7) {
      c.setRGB(texels[o] / 255, texels[o + 1] / 255, texels[o + 2] / 255, THREE.SRGBColorSpace)
      const ratio = luma(c.r, c.g, c.b) / meanLuma
      const g = lawnGrain(ratio, LAWN_MID_STRENGTH, 1) * lawnGrain(ratio, LAWN_NEAR_STRENGTH, 1)
      sum += g
      sumSq += g * g
      lo = Math.min(lo, g)
      n++
    }
    const m = sum / n
    expect(Math.abs(m - 1)).toBeLessThan(0.03)
    expect(Math.sqrt(sumSq / n - m * m)).toBeGreaterThan(0.1)
    expect(lo).toBeGreaterThan(0.4)
  })

  it('compiles the detail layers at the faded strengths the tests pin', () => {
    const { fragmentShader } = compiledLawn()
    for (const [near, far] of [LAWN_NEAR_FADE, LAWN_MID_FADE]) expect(fragmentShader).toContain(`smoothstep(${near.toFixed(5)}, ${far.toFixed(5)}, dist)`)
    expect(fragmentShader).toContain(`* ${LAWN_NEAR_STRENGTH.toFixed(5)} *`)
    expect(fragmentShader).toContain(`* ${LAWN_MID_STRENGTH.toFixed(5)} *`)
  })
})
