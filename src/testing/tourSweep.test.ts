import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { type SweepPoint, sweepTour } from './tourSweep'

const VIEW = { near: 60, fills: 40, fov: 80, aspect: 16 / 9, ground: new Set(['terrain']), ride: new Set(['station']) }

/** A flight along +x at `z`, 5 units a step (none of them on a wall), looking ahead. */
const flight = (z: number): SweepPoint[] =>
  Array.from({ length: 41 }, (_, i) => ({ progress: i / 40, at: new THREE.Vector3(i * 5 - 98, 0, z), dir: new THREE.Vector3(1, 0, 0) }))

function tower(name: string, instanced = false): THREE.Mesh {
  const geometry = new THREE.BoxGeometry(20, 200, 20)
  const mesh = instanced ? new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial(), 1) : new THREE.Mesh(geometry)
  if (mesh instanceof THREE.InstancedMesh) mesh.setMatrixAt(0, new THREE.Matrix4())
  mesh.name = name
  mesh.updateMatrixWorld()
  return mesh
}

describe('sweepTour', () => {
  it.each([false, true])('sees the camera go into a tower and out of its single-sided walls (instanced: %s)', (instanced) => {
    const { through, fullest } = sweepTour(flight(1), [tower('minaret', instanced)], VIEW)
    expect(through).toHaveLength(2)
    expect(through[0].object).toMatch(/^minaret at/)
    expect(through[0].progress).toBeCloseTo(0.425, 1)
    expect(fullest.share).toBe(1)
  })

  it('measures how close a thing flown past comes', () => {
    const { nearest, through, fullest } = sweepTour(flight(35), [tower('minaret')], VIEW)
    expect(through).toEqual([])
    expect(nearest).toHaveLength(1)
    expect(nearest[0].distance).toBeCloseTo(25, 5)
    expect(fullest.share).toBeLessThan(0.5)
  })

  it('leaves the ground out of the nearest, the ride out of the view, and a far thing out of both', () => {
    expect(sweepTour(flight(35), [tower('terrain')], VIEW).nearest).toEqual([])
    expect(sweepTour(flight(1), [tower('station')], VIEW)).toMatchObject({ nearest: [{ ride: true }], fullest: { share: 0 } })
    expect(sweepTour(flight(500), [tower('minaret')], VIEW)).toMatchObject({ nearest: [], through: [], fullest: { share: 0 } })
  })
})
