import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { buildWeaponGeometry, createWeaponMaterial } from './weaponModel'

describe('the gun reads in the dark (#2294)', () => {
  it('measures each box face in model units, so an edge line is as wide on every part', () => {
    const geo = buildWeaponGeometry()
    const { aFace, position } = geo.attributes
    expect(aFace.count).toBe(position.count)
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    // The first part is the receiver, an unrotated box: 6 faces of 4 vertices
    for (let face = 0; face < 6; face++) {
      const i = face * 4
      const corner = (n: number, out: THREE.Vector3) => out.fromBufferAttribute(position, i + n)
      expect(aFace.getZ(i)).toBeCloseTo(corner(0, a).distanceTo(corner(1, b)))
      expect(aFace.getW(i)).toBeCloseTo(corner(0, a).distanceTo(corner(2, b)))
    }
    geo.dispose()
  })

  it('patches the shader chunks the light floor hangs on', () => {
    const { standard } = THREE.ShaderLib
    const horizon = new THREE.Color('#3a2a48')
    const material = createWeaponMaterial(horizon)
    const shader = { uniforms: {}, vertexShader: standard.vertexShader, fragmentShader: standard.fragmentShader }
    material.onBeforeCompile(shader as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer)
    expect(shader.uniforms).toMatchObject({ uHorizon: { value: horizon } })
    expect(shader.vertexShader).toContain('vFace = aFace;')
    expect(shader.fragmentShader).toContain('outgoingLight = max(outgoingLight,')
    material.dispose()
  })
})
