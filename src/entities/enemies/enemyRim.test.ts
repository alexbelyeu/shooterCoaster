import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { BIRD_MOON, RIM_LIFT, SHEEN, setRimLift, withRim, withVertexPatch } from './enemyRim'

/** Runs the material's patch on a stand-in shader and returns the uniforms it wired. */
function compiledUniforms(material: THREE.Material): Record<string, { value: unknown }> {
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' } as unknown as THREE.WebGLProgramParametersWithUniforms
  material.onBeforeCompile(shader, undefined as unknown as THREE.WebGLRenderer)
  return shader.uniforms
}

describe('setRimLift', () => {
  afterEach(() => setRimLift(1))

  it('reaches a material made after it ran, and goes back to 1 (#829)', () => {
    setRimLift(2.5)
    const late = compiledUniforms(withRim(new THREE.MeshPhongMaterial(), { intensity: 0.4 }))
    expect(late.uRimLift).toBe(RIM_LIFT)
    expect(late.uRimLift.value).toBe(2.5)
    expect(late.uRimIntensity.value).toBe(0.4)
    setRimLift(1)
    expect(late.uRimLift.value).toBe(1)
  })

  it('lays a sheen over the body only when the night asks for one (#2942)', () => {
    const { uSheen } = compiledUniforms(withRim(new THREE.MeshPhongMaterial()))
    expect(uSheen).toBe(SHEEN)
    setRimLift(3.5, 0.5)
    expect(uSheen.value).toBe(0.5)
    setRimLift(2.5)
    expect(uSheen.value).toBe(0)
  })

  it("lights the birds' feathers only on a night that asks for it (#3074)", () => {
    setRimLift(2.5, 0, 1.2)
    expect(BIRD_MOON.value).toBe(1.2)
    setRimLift(1)
    expect(BIRD_MOON.value).toBe(0)
  })

  it('shares one lift across every rim material', () => {
    const a = compiledUniforms(withRim(new THREE.MeshPhongMaterial()))
    const b = compiledUniforms(withRim(new THREE.MeshStandardMaterial()))
    expect(a.uRimLift).toBe(b.uRimLift)
  })
})

describe('withVertexPatch', () => {
  it('moves the vertices, keeps the rim and gets a program of its own', () => {
    const material = withVertexPatch(withRim(new THREE.MeshStandardMaterial()), 'beat', {}, 'attribute float beat;', 'transformed.y += beat;')
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: '' }
    material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer)
    expect(shader.vertexShader).toContain('#include <common>\nattribute float beat;')
    expect(shader.vertexShader).toContain('#include <begin_vertex>\ntransformed.y += beat;')
    expect(shader.uniforms).toHaveProperty('uRimLift')
    expect(material.customProgramCacheKey()).not.toBe(withRim(new THREE.MeshStandardMaterial()).customProgramCacheKey())
  })
})
