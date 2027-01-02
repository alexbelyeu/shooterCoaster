import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { BALLOON_GEO, BALLOON_STRING_GEO } from './SharedEnemyAssets'
import {
  CROW_EYES_GEO, BIRD_FEATHER_MAT, CROW_FLINCH_MAT, CROW_FLINCH_POSE, CROW_GEO, createBirdFeatherMaterial, birdWingPose,
} from './birdEnemyAssets'
import { FFISH_GEO, FFISH_MAT, FFISH_WING_GEO, JELLY_GEO } from './oceanEnemyAssets'
import {
  SNOWMAN_ARM_GEO, SNOWMAN_BODY_GEO, SNOWMAN_BRUTE_GEO, SNOWMAN_GEO, SNOWMAN_LEFT_ARM_FLEET, SNOWMAN_SCOUT_GEO,
} from './arcticEnemyAssets'
import { SCORPION_GEO, SCORPION_TAIL_GEO } from './desertEnemyAssets'
import {
  CLIMBER_ARM_GEO, CLIMBER_BODY_GEO, CLIMBER_LEGS_GEO, DUST_BUNNY_GEO, DUST_BUNNY_PAINTS, dustBunnyRoll, LANTERNFLY_FLASH_MAT,
  LANTERNFLY_FOLDED, LANTERNFLY_FOREWING_PIVOT, LANTERNFLY_GEO, LANTERNFLY_HINDWING_PIVOT, LANTERNFLY_MAT, LANTERNFLY_OPEN, RAT_BODY_GEO,
  RAT_SNOUT_GEO, RAT_TAIL_GEO, createLanternflyFlashMaterial, createLanternflyMaterial,
} from './gymEnemyAssets'

/** The standard shader as `material` patches it. */
function compiled(material: THREE.Material): THREE.WebGLProgramParametersWithUniforms {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard
  const shader = { vertexShader, fragmentShader, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms
  material.onBeforeCompile(shader, undefined as unknown as THREE.WebGLRenderer)
  return shader
}

describe('crow model', () => {
  it('tags body, both inner and both outer wings for the flap shader', () => {
    const tags = new Set(CROW_GEO.attributes.aWing.array)
    expect([...tags].sort((a, b) => a - b)).toEqual([-2, -1, 0, 1, 2])
  })

  it('flaps the wings after begin_vertex in the physical vertex shader', () => {
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: '' }
    BIRD_FEATHER_MAT.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer)
    const patched = shader.vertexShader
    expect(shader.uniforms).toHaveProperty('uWingFlap')
    expect(patched).toContain('attribute float aWing;')
    expect(patched).toMatch(/#include <begin_vertex>\s+\{\s+float side = sign\(aWing\)/)
  })

  it('shares one program between every crow instance and the warm-up material', () => {
    const material = createBirdFeatherMaterial({ value: new THREE.Vector2() })
    expect(material.customProgramCacheKey()).toBe(BIRD_FEATHER_MAT.customProgramCacheKey())
    material.dispose()
  })

  it('flinches with the wing patch, its wings snapped up', () => {
    expect(CROW_FLINCH_MAT.customProgramCacheKey()).toMatch(/-crow-wing$/)
    expect(CROW_FLINCH_POSE.x).toBeLessThan(-1)
  })

  it('stays inside the brief\'s 600 triangles', () => {
    const triangles = (CROW_GEO.attributes.position.count + CROW_EYES_GEO.attributes.position.count) / 3
    expect(triangles).toBeLessThanOrEqual(600)
  })

  it('beats down faster than it lifts, the hand trailing the arm', () => {
    const pose = new THREE.Vector2()
    const arm = (phase: number) => birdWingPose(phase, pose, 0).x
    let down = 0
    for (let i = 0; i < 360; i++) if (arm(((i + 1) / 360) * 2 * Math.PI) > arm((i / 360) * 2 * Math.PI)) down++
    expect(down).toBeLessThan(180)
    expect(birdWingPose(Math.PI, pose, 0).y).toBeGreaterThan(0.2)
  })

  it('folds the hand back along the arm when tucked, whatever the beat', () => {
    const tucked = birdWingPose(0, new THREE.Vector2(), 1)
    expect(Math.abs(Math.abs(tucked.y) - Math.PI)).toBeLessThan(0.5)
    expect(birdWingPose(2, new THREE.Vector2(), 1).distanceTo(tucked)).toBeLessThan(1e-9)
  })
})

describe('merged enemy parts', () => {
  const box = (g: THREE.BufferGeometry) => {
    g.computeBoundingBox()
    return g.boundingBox!
  }

  it('stacks the snowman body from the bottom ball to the top of the head', () => {
    const { min, max } = box(SNOWMAN_BODY_GEO)
    expect(min.y).toBeCloseTo(-20)
    expect(max.y).toBeCloseTo(52)
  })

  it('reaches the snowman arm out along +x from its shoulder, and the left one out along -x', () => {
    const { min, max } = box(SNOWMAN_ARM_GEO)
    expect(min.x).toBeGreaterThan(-1)
    expect(max.x).toBeGreaterThan(15)
    expect(box(SNOWMAN_LEFT_ARM_FLEET.geometry).min.x).toBeCloseTo(-max.x)
  })

  it("keeps the mirrored left arm's faces to the front: each winds the way its normal points", () => {
    const { position, normal } = SNOWMAN_LEFT_ARM_FLEET.geometry.attributes
    const at = (i: number) => new THREE.Vector3().fromBufferAttribute(position, i)
    for (let i = 0; i < position.count; i += 3) {
      const face = at(i + 1).sub(at(i)).cross(at(i + 2).sub(at(i)))
      expect(face.dot(new THREE.Vector3().fromBufferAttribute(normal, i))).toBeGreaterThan(0)
    }
  })

  it("keeps the scorpion and the snow family under their briefs' triangle caps (docs/art/ENEMIES.md)", () => {
    const tris = (...gs: THREE.BufferGeometry[]) => gs.reduce((n, g) => n + (g.index ?? g.attributes.position).count / 3, 0)
    const arms = [SNOWMAN_ARM_GEO, SNOWMAN_ARM_GEO]
    expect(tris(SCORPION_GEO, SCORPION_TAIL_GEO)).toBeLessThanOrEqual(700)
    expect(tris(SNOWMAN_SCOUT_GEO, ...arms)).toBeLessThanOrEqual(500)
    expect(tris(SNOWMAN_GEO, ...arms)).toBeLessThanOrEqual(600)
    expect(tris(SNOWMAN_BRUTE_GEO, ...arms)).toBeLessThanOrEqual(900)
  })

  it('places the balloon knot under its stretched body, as the meshes had them', () => {
    const { min, max } = box(BALLOON_GEO)
    expect(max.y).toBeCloseTo(39)
    expect(min.y).toBeCloseTo(-39)
  })

  it("keeps the balloon, knot and string under the brief's 300 triangles", () => {
    const tris = (g: THREE.BufferGeometry) => (g.index ?? g.attributes.position).count / 3
    expect(tris(BALLOON_GEO) + tris(BALLOON_STRING_GEO)).toBeLessThanOrEqual(300)
  })

  it('paints the flying fish in one geometry: dark eyes in front, the pale belly underneath', () => {
    const { position, color } = FFISH_GEO.attributes
    let eyes = 0
    let belly = 0
    for (let i = 0; i < color.count; i++) {
      if (color.getX(i) < 0.01) eyes++
      else if (color.getX(i) > 0.6 && position.getY(i) < 0) belly++
    }
    expect(eyes).toBe(2 * new THREE.SphereGeometry(0.27, 5, 3).toNonIndexed().attributes.position.count)
    expect(belly).toBeGreaterThan(0)
    expect(FFISH_MAT.vertexColors).toBe(true)
  })

  it("keeps the jellyfish and the flying fish (body and both wing-fins) under the brief's 500 and 400 triangles", () => {
    const tris = (g: THREE.BufferGeometry) => g.attributes.position.count / 3
    expect(tris(JELLY_GEO)).toBeLessThanOrEqual(500)
    expect(tris(FFISH_GEO) + 2 * tris(FFISH_WING_GEO)).toBeLessThanOrEqual(400)
  })
})

describe('climber model', () => {
  const tris = (g: THREE.BufferGeometry) => g.attributes.position.count / 3

  it("stays under the brief's 700-triangle cap: body, two arms, legs", () => {
    expect(tris(CLIMBER_BODY_GEO) + 2 * tris(CLIMBER_ARM_GEO) + tris(CLIMBER_LEGS_GEO)).toBeLessThanOrEqual(700)
  })

  it('is lighter on top than underneath', () => {
    const { normal, color } = CLIMBER_BODY_GEO.attributes
    for (let i = 0; i < normal.count; i++) {
      if (normal.getY(i) > 0.9 && color.getX(i) > 0.8) expect(color.getX(i)).toBeGreaterThan(0.85)
    }
  })
})

describe('gym pests (#515)', () => {
  const tris = (g: THREE.BufferGeometry) => g.attributes.position.count / 3

  it("keep under the briefs' triangle caps: rat 600, dust bunny 500", () => {
    expect(tris(RAT_BODY_GEO) + tris(RAT_SNOUT_GEO) + tris(RAT_TAIL_GEO)).toBeLessThanOrEqual(600)
    expect(tris(DUST_BUNNY_GEO)).toBeLessThanOrEqual(500)
  })

  it("rolls the dust bunny's fluff about x by its morph targets and leaves its eyes on its front (#806)", () => {
    const g = DUST_BUNNY_GEO
    const [toward, across] = g.morphAttributes.position
    const gloss = g.attributes.aGloss
    const w = [0, 0]
    const roll = 1.1
    dustBunnyRoll(w, roll)
    let worst = 0
    let eyes = 0
    for (let i = 0; i < g.attributes.position.count; i++) {
      const [x, y, z] = [g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i)]
      const eye = gloss.getX(i) === 1
      if (eye) eyes++
      const [ry, rz] = eye ? [y, z] : [y * Math.cos(roll) - z * Math.sin(roll), y * Math.sin(roll) + z * Math.cos(roll)]
      const mx = x + w[0] * toward.getX(i) + w[1] * across.getX(i)
      const my = y + w[0] * toward.getY(i) + w[1] * across.getY(i)
      const mz = z + w[0] * toward.getZ(i) + w[1] * across.getZ(i)
      worst = Math.max(worst, Math.hypot(mx - x, my - ry, mz - rz))
    }
    expect(eyes).toBeGreaterThan(0)
    expect(worst).toBeLessThan(1e-4)
    expect(g.morphTargetsRelative).toBe(true)
  })

  it("glosses the dust bunny's eyes: every patch lands in the standard shader, one program with the warm-up", () => {
    const { vertexShader: vertex, fragmentShader: fragment } = compiled(DUST_BUNNY_PAINTS[0])
    expect(vertex).toMatch(/#include <common>\nattribute float aGloss;/)
    expect(vertex).toMatch(/#include <begin_vertex>\nvGloss = aGloss;/)
    expect(fragment).toMatch(/#include <common>\nvarying float vGloss;/)
    expect(fragment).toMatch(/#include <roughnessmap_fragment>\nroughnessFactor = mix\(roughnessFactor, [\d.]+, vGloss\);/)
    expect(fragment).toMatch(/#include <metalnessmap_fragment>\nmetalnessFactor = mix\(metalnessFactor, [\d.]+, vGloss\);/)
    expect(DUST_BUNNY_PAINTS[0].customProgramCacheKey()).toMatch(/-eye-gloss$/)
  })

  it('give the rat its pink ears, nose and tail', () => {
    const pink = (g: THREE.BufferGeometry) => {
      const c = g.attributes.color
      let n = 0
      for (let i = 0; i < c.count; i++) if (c.getX(i) > c.getY(i) * 1.6) n++
      return n
    }
    expect(pink(RAT_BODY_GEO)).toBeGreaterThan(0)
    expect(pink(RAT_SNOUT_GEO)).toBeGreaterThan(0)
    expect(pink(RAT_TAIL_GEO)).toBe(RAT_TAIL_GEO.attributes.color.count)
  })
})

describe('lanternfly model (#516)', () => {
  const geo = LANTERNFLY_GEO
  const tagOf = (i: number) => geo.attributes.aWing.getX(i)
  /** Vertex indices of one part (0 body, ±1 forewing, ±2 hindwing). */
  const part = (tag: number) => [...Array(geo.attributes.position.count).keys()].filter((i) => tagOf(i) === tag)

  it("is one mesh under the brief's 500-triangle cap: body and four wings, each tagged for the shader", () => {
    expect(geo.attributes.position.count / 3).toBeLessThanOrEqual(500)
    expect([...new Set(geo.attributes.aWing.array)].sort((a, b) => a - b)).toEqual([-2, -1, 0, 1, 2])
  })

  it('mirrors each wing for the left side, facing out of the wall like the right', () => {
    const pos = geo.attributes.position
    for (const tag of [1, 2]) {
      const xs = (t: number) => part(t).map((i) => pos.getX(i))
      expect(Math.min(...xs(tag))).toBeCloseTo(-Math.max(...xs(-tag)))
      expect(geo.attributes.normal.getZ(part(tag)[0])).toBeGreaterThan(0.8)
      expect(geo.attributes.normal.getZ(part(-tag)[0])).toBeGreaterThan(0.8)
    }
  })

  it('paints the hindwings red with the white band, the forewings spotted beige', () => {
    const c = geo.attributes.color
    const count = (tag: number, test: (r: number, gr: number, b: number) => boolean) =>
      part(tag).filter((i) => test(c.getX(i), c.getY(i), c.getZ(i))).length
    expect(count(2, (r, g) => r > 0.5 && g < 0.1)).toBeGreaterThan(0)
    expect(count(2, (r, g, b) => r > 0.7 && g > 0.7 && b > 0.7)).toBeGreaterThan(0)
    expect(count(1, (r, g, b) => r < 0.02 && g < 0.02 && b < 0.02)).toBeGreaterThan(0)
    expect(count(1, (r, g) => r > 0.5 && g < 0.1)).toBe(0)
  })

  it('bounds the wings opened as well as folded, for frustum culling', () => {
    // The open pose as Lanternfly's groups had it: about the shoulder, Euler ZYX over the hindwing's fan.
    const at = (tag: number, p: typeof LANTERNFLY_OPEN) => {
      const s = Math.sign(tag)
      const hind = Math.abs(tag) === 2
      const [px, py, pz] = hind ? LANTERNFLY_HINDWING_PIVOT : LANTERNFLY_FOREWING_PIVOT
      return new THREE.Matrix4().compose(
        new THREE.Vector3(s * px, py, pz),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s * (hind ? p.hindRoll : p.foreRoll), s * (hind ? p.hindSwing : p.foreSwing), 'ZYX')),
        new THREE.Vector3(hind ? p.hindFan : 1, 1, 1),
      )
    }
    const v = new THREE.Vector3()
    let outside = 0
    for (const tag of [-2, -1, 1, 2]) {
      const open = at(tag, LANTERNFLY_OPEN).multiply(at(tag, LANTERNFLY_FOLDED).invert())
      for (const i of part(tag)) {
        if (!geo.boundingSphere!.containsPoint(v.fromBufferAttribute(geo.attributes.position, i).applyMatrix4(open))) outside++
      }
    }
    expect(outside).toBe(0)
  })

  it('opens its wings in the vertex shader, one program for every lanternfly, its hit flash and the warm-up', () => {
    const { vertexShader: patched, fragmentShader, uniforms } = compiled(LANTERNFLY_MAT)
    expect(patched).toContain('uniform float uLanternflyWings;')
    expect(uniforms.uLanternflyWings).toEqual({ value: 0 })
    expect(fragmentShader).toMatch(/#include <emissivemap_fragment>\ntotalEmissiveRadiance \+= diffuseColor\.rgb \* 0\.8;/)
    expect(patched).toMatch(/#include <begin_vertex>\s+\{\s+float side = sign\(aWing\)/)
    const wings = { value: 0.5 }
    const material = createLanternflyMaterial(wings)
    const flash = createLanternflyFlashMaterial(wings)
    expect(material.customProgramCacheKey()).toBe(LANTERNFLY_MAT.customProgramCacheKey())
    expect(flash.customProgramCacheKey()).toBe(LANTERNFLY_FLASH_MAT.customProgramCacheKey())
    expect(flash.customProgramCacheKey()).toMatch(/-lanternfly-wings$/)
    material.dispose()
    flash.dispose()
  })
})
