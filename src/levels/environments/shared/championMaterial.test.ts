import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { championMaterial } from './championMaterial'

describe('championMaterial', () => {
  it("puts its tones where three's Lambert program has the normal and the lights, before it lights the paint", () => {
    const material = championMaterial()
    const { vertexShader, fragmentShader } = THREE.ShaderLib.lambert
    const shader = { uniforms: {}, vertexShader, fragmentShader }
    material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer)
    expect(shader.vertexShader).toContain('vDome = ')
    const order = ['#include <lights_pars_begin>', '#include <normal_fragment_begin>', 'totalEmissiveRadiance = paint', '#include <lights_lambert_fragment>', 'outgoingLight += uRimColor']
    const at = order.map((s) => shader.fragmentShader.indexOf(s))
    expect(at).not.toContain(-1)
    expect(at).toEqual([...at].sort((a, b) => a - b))
  })
})
