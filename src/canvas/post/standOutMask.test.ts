import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { installTargetMask } from './standOutMask'

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera()
const target = new THREE.Mesh()
const scenery = new THREE.Mesh()

/** A renderer that draws as three's does, as far as the mask goes: `setMaterial`, then the draw. */
function fakeRenderer() {
  const colorMask = vi.fn()
  const setBlending = vi.fn()
  const state = { setMaterial: vi.fn(), setBlending }
  const gl = {
    state,
    getContext: () => ({ colorMask }),
    renderBufferDirect: (_c: unknown, _s: unknown, _g: unknown, material: THREE.Material) => state.setMaterial(material, false),
  }
  return { gl: gl as unknown as THREE.WebGLRenderer, state, colorMask, setBlending }
}

describe('installTargetMask (#2770)', () => {
  let r: ReturnType<typeof fakeRenderer>
  let mask: ReturnType<typeof installTargetMask>
  const draw = (mesh: THREE.Mesh, material: THREE.Material, from: THREE.Scene | null = scene) =>
    r.gl.renderBufferDirect(camera, from as THREE.Scene, mesh.geometry, material, mesh, null)

  beforeEach(() => {
    registerCollisionTarget({ id: 't', getPosition: () => target.position, radiusSq: 1, onHit: () => {}, drawnBy: () => target })
    r = fakeRenderer()
    mask = installTargetMask(r.gl, scene, () => camera)
    mask.mark()
  })
  afterEach(() => {
    mask.remove()
    unregisterCollisionTarget('t')
  })

  it('clears the alpha a solid target draws and leaves solid scenery alone', () => {
    draw(scenery, new THREE.MeshBasicMaterial())
    expect(r.setBlending).not.toHaveBeenCalled()
    draw(target, new THREE.MeshBasicMaterial())
    expect(r.setBlending.mock.calls[0].slice(0, 7)).toEqual([
      THREE.CustomBlending, THREE.AddEquation, THREE.OneFactor, THREE.ZeroFactor, THREE.AddEquation, THREE.ZeroFactor, THREE.ZeroFactor,
    ])
    expect(r.colorMask).not.toHaveBeenCalled()
  })

  it('holds the alpha under see-through scenery, for that draw only', () => {
    draw(scenery, new THREE.MeshBasicMaterial({ transparent: true }))
    draw(target, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending }))
    expect(r.colorMask.mock.calls).toEqual([[true, true, true, false], [true, true, true, true], [true, true, true, false], [true, true, true, true]])
  })

  it("leaves a shadow's draw alone, and three as it was once removed", () => {
    draw(target, new THREE.MeshBasicMaterial(), null)
    expect(scene.children).toHaveLength(1)
    mask.remove()
    draw(target, new THREE.MeshBasicMaterial())
    expect(r.setBlending).not.toHaveBeenCalled()
    expect(scene.children).toHaveLength(0)
  })

  it('hooks calls three still makes', () => {
    const renderer = readFileSync(createRequire(import.meta.url).resolve('three').replace(/build\/.*$/, 'src/renderers/WebGLRenderer.js'), 'utf8')
    expect(renderer).toContain('_this.renderBufferDirect( camera, scene, geometry, material, object, group )')
    expect(renderer).toContain('state.setMaterial( material, frontFaceCW )')
  })
})
