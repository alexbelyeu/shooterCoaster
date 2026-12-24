import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { GUN_FINISHES } from './gunFinish'
import { buildWeaponGeometry, createWeaponMaterial } from './weaponModel'

describe('the gun reads in the dark (#2294)', () => {
  it('measures the box faces of the receiver in model units', () => {
    const geo = buildWeaponGeometry()
    const { aFace, position } = geo.attributes
    expect(aFace.count).toBe(position.count)
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    for (let i = 0; i < 24; i += 4) {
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
    material.onBeforeCompile(shader as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer)
    expect(shader.uniforms).toMatchObject({ uHorizon: { value: horizon } })
    expect(shader.vertexShader).toContain('vFace = aFace;')
    expect(shader.fragmentShader).toContain('outgoingLight = max(outgoingLight,')
    expect(shader.fragmentShader).toContain('diffuseColor.rgb = mix(diffuseColor.rgb, uMark, mark);')
    material.dispose()
  })

  it('draws every finish on one program and the same geometry (#2560)', () => {
    const made = GUN_FINISHES.map((f) => ({ material: createWeaponMaterial(new THREE.Color(), f), geo: buildWeaponGeometry(f) }))
    expect(new Set(made.map(({ material }) => material.customProgramCacheKey())).size).toBe(1)
    expect(new Set(made.map(({ geo }) => geo.attributes.position.count)).size).toBe(1)
    for (const { material, geo } of made) {
      material.dispose()
      geo.dispose()
    }
  })
})
