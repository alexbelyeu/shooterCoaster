import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { GUN_FINISHES } from './gunFinish'
import { DRUM_STEP, TIP, buildWeaponGeometry, createWeaponMaterial } from './weaponModel'

describe('the gun reads in the dark (#2294)', () => {
  it('unrolls the barrel, the first part, in model units, for the edge line and the finish\'s mark', () => {
    const geo = buildWeaponGeometry()
    const { aFace, aPart, position } = geo.attributes
    expect(aFace.count).toBe(position.count)
    const ring = 21
    expect(aFace.getX(0)).toBe(0)
    expect(aFace.getX(ring - 1)).toBeCloseTo(aFace.getZ(0))
    expect(aFace.getY(0) - aFace.getY(ring)).toBeCloseTo(0.62)
    expect(Math.abs(position.getZ(0) - position.getZ(ring))).toBeCloseTo(0.62)
    expect(aPart.getX(0)).toBe(1)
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
    expect(shader.vertexShader).toContain('objectNormal.xy = turn * objectNormal.xy;')
    expect(shader.vertexShader).toContain('transformed.xy = turn * transformed.xy;')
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

describe('the gallery gun (#2856)', () => {
  const geo = buildWeaponGeometry()
  const { aPart, color, position } = geo.attributes
  const v = new THREE.Vector3()

  it('fits the box the layout\'s reach was measured on, its mouth at the muzzle tip', () => {
    const { min, max } = geo.boundingBox!
    expect(Math.max(max.x, -min.x)).toBeLessThanOrEqual(0.10501)
    expect(max.y).toBeLessThanOrEqual(0.2475)
    expect(min.y).toBeGreaterThanOrEqual(-0.384)
    expect(max.z).toBeLessThanOrEqual(0.38001)
    expect(min.z).toBeGreaterThanOrEqual(-0.92001)
    expect(min.z - TIP.z).toBeLessThan(0.02)
  })

  it('turns only the drum, whose panels change places at each step', () => {
    const paintAt = new Map<number, string>()
    for (let i = 0; i < position.count; i++) {
      if (!aPart.getY(i)) continue
      v.fromBufferAttribute(position, i)
      expect(Math.hypot(v.x, v.y)).toBeCloseTo(0.105)
      const panel = ((Math.atan2(v.y, v.x) + 2.5 * Math.PI) / DRUM_STEP) % 8
      const onEdge = Math.abs(panel - Math.round(panel)) < 0.1
      if (!onEdge) paintAt.set(Math.floor(panel), [color.getX(i), color.getY(i), color.getZ(i)].join())
    }
    expect(paintAt.size).toBe(8)
    for (let p = 0; p < 8; p++) {
      expect(paintAt.get(p)).not.toBe(paintAt.get((p + 1) % 8))
      expect(paintAt.get(p)).toBe(paintAt.get((p + 2) % 8))
    }
  })
})
