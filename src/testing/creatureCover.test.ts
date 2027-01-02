import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { coverBound } from './creatureCover'

function bound(radius: number, ...position: [number, number, number]) {
  const camera = new THREE.PerspectiveCamera(90, 1, 0.1, 1000)
  camera.updateMatrixWorld()
  const group = new THREE.Group()
  group.position.set(...position)
  group.add(new THREE.Mesh(new THREE.SphereGeometry(radius)))
  group.updateMatrixWorld(true)
  return { group, share: coverBound(group, camera) }
}

describe('coverBound (#3403)', () => {
  it('is never under what a creature can cover, and small for a far one', () => {
    const { share } = bound(1, 0, 0, -10)
    expect(share).toBeGreaterThan(Math.PI / 400)
    expect(share).toBeLessThan(0.02)
  })

  it('leaves out one behind the rider, beside the view or hidden', () => {
    expect(bound(1, 0, 0, 10).share).toBe(0)
    expect(bound(1, 30, 0, -10).share).toBe(0)
    const { group } = bound(1, 0, 0, -10)
    group.visible = false
    expect(coverBound(group, new THREE.PerspectiveCamera())).toBe(0)
  })

  it('counts only the part in view, and takes one round the lens for the whole picture', () => {
    expect(bound(1, 10, 0, -10).share).toBeLessThan(bound(1, 0, 0, -10).share)
    expect(bound(2, 0, 1, -1).share).toBe(1)
  })
})
