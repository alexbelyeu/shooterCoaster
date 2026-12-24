import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { BOUNCE } from './sandRipples'
import { buildPyramidStone, createPyramidStoneMaterial } from './pyramidStone'

describe('pyramid stone', () => {
  it('fills exactly the blocks it is given, a face in one plane', () => {
    const geo = buildPyramidStone([{ pos: [0, 40, 0], size: [800, 80, 800] }])
    geo.computeBoundingBox()
    expect(geo.boundingBox).toEqual(new THREE.Box3(new THREE.Vector3(-400, 0, -400), new THREE.Vector3(400, 80, 400)))
  })

  it('lays its walls in courses: light and dark bands up the face', () => {
    const { position, color, normal } = buildPyramidStone([{ pos: [0, 40, 0], size: [800, 80, 800] }]).attributes
    const sums = [0, 0, 0, 0, 0]
    for (let i = 0; i < position.count; i += 6) {
      if (normal.getX(i) > -0.5) continue
      const y = (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3
      sums[Math.floor(y / 16)] += color.getY(i)
    }
    expect(Math.min(sums[1], sums[3])).toBeGreaterThan(1.3 * Math.max(sums[0], sums[2], sums[4]))
  })

  it('adds the bounce light where the hemisphere light is in scope', () => {
    const { vertexShader, fragmentShader } = THREE.ShaderLib.phong
    const shader = { vertexShader, fragmentShader, uniforms: {} }
    createPyramidStoneMaterial(0).onBeforeCompile(shader as never, null as never)
    const at = shader.fragmentShader.indexOf(BOUNCE)
    expect(at).toBeGreaterThan(shader.fragmentShader.indexOf('#include <lights_pars_begin>'))
  })
})
