import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { patchSandShader, SINKHOLE_HOLE } from './sandRipples'

describe('patchSandShader', () => {
  it('injects the ripple into Phong after the normal is known and before lighting', () => {
    const shader = { vertexShader: THREE.ShaderLib.phong.vertexShader, fragmentShader: THREE.ShaderLib.phong.fragmentShader }
    patchSandShader(shader)
    expect(shader.vertexShader).toContain('vSandPos = (modelMatrix')
    const f = shader.fragmentShader
    const at = f.indexOf('sandRipples(vSandPos.xz)')
    expect(at).toBeGreaterThan(f.indexOf('#include <normal_fragment_maps>'))
    expect(at).toBeLessThan(f.indexOf('#include <lights_phong_fragment>'))
  })

  it('reaches fwidth() outside any branch on the per-pixel sand mask', () => {
    const shader = { vertexShader: THREE.ShaderLib.phong.vertexShader, fragmentShader: THREE.ShaderLib.phong.fragmentShader }
    patchSandShader(shader)
    const f = shader.fragmentShader
    const body = f.slice(f.indexOf('float flatness'), f.indexOf('sandRipples(vSandPos.xz)'))
    expect(body).not.toMatch(/\bif\s*\(/)
  })

  it('bands steep ground in strata before lighting, with no branch round fwidth()', () => {
    const shader = { vertexShader: THREE.ShaderLib.phong.vertexShader, fragmentShader: THREE.ShaderLib.phong.fragmentShader }
    patchSandShader(shader)
    const f = shader.fragmentShader
    const at = f.indexOf('0.9 * bank')
    expect(at).toBeGreaterThan(f.indexOf('float bank'))
    expect(at).toBeLessThan(f.indexOf('#include <lights_phong_fragment>'))
    expect(f.slice(f.indexOf('float layer'), at)).not.toMatch(/\bif\s*\(/)
  })

  it("cuts the Giant Scorpion's sinkhole out of the ground (#1365)", () => {
    const shader = { vertexShader: THREE.ShaderLib.phong.vertexShader, fragmentShader: THREE.ShaderLib.phong.fragmentShader, uniforms: {} }
    patchSandShader(shader)
    expect(shader.uniforms).toHaveProperty('uSinkhole', SINKHOLE_HOLE)
    expect(shader.fragmentShader).toContain('uSinkhole.z) discard')
  })
})
