import { describe, expect, it } from 'vitest'
import type * as THREE from 'three'
import { JELLY_CHARGE_MATS, JELLY_FLASH_MATS, JELLY_GEO, OCEAN_ENEMY_WARMUP } from './oceanEnemyAssets'

const FAKE = '#include <common>\n#include <begin_vertex>\n#include <emissivemap_fragment>\n#include <opaque_fragment>\n#include <fog_fragment>'
const count = (text: string, part: string) => text.split(part).length - 1

describe('jelly shader patches', () => {
  it('runs the rim and the jelly patch once each, so no GLSL declaration is repeated', () => {
    const material = JELLY_CHARGE_MATS[0][0]
    const shader = { uniforms: {}, vertexShader: FAKE, fragmentShader: FAKE } as unknown as THREE.WebGLProgramParametersWithUniforms
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
    expect(count(shader.vertexShader, 'uniform float uJellySwim')).toBe(1)
    expect(count(shader.fragmentShader, 'uniform float uJellySwim')).toBe(1)
    expect(count(shader.fragmentShader, 'uRimColor;')).toBe(1)
    expect(Object.keys(shader.uniforms)).toEqual(expect.arrayContaining(['uJellySwim', 'uRimColor']))
  })
})

describe('jelly hit flash (#3268)', () => {
  it("is the jelly's own see-through shader, in no new program, and is warmed with the ocean", () => {
    expect(JELLY_FLASH_MATS).toHaveLength(JELLY_CHARGE_MATS[0].length)
    for (const flash of JELLY_FLASH_MATS) {
      expect(flash.customProgramCacheKey()).toBe(JELLY_CHARGE_MATS[0][0].customProgramCacheKey())
      expect(flash.transparent && flash.toneMapped).toBe(true)
      expect(OCEAN_ENEMY_WARMUP).toContain(flash)
    }
  })
})

describe('jelly geometry', () => {
  it('has no zero-length normal: one is NaN in the shader, and a NaN pixel blacks the frame through the bloom (26 Dec)', () => {
    const n = JELLY_GEO.attributes.normal
    for (let i = 0; i < n.count; i++) expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeGreaterThan(0.99)
  })
})
