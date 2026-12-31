import { Vector3 } from 'three'
import { expect, it } from 'vitest'
import { wallTurn } from './wallTurn'

it.each([1, -1] as const)('stands a figure up its wall, facing out (1) or in (-1): %i', (side) => {
  const wall = { right: { x: 0, y: 0, z: -1 }, up: { x: 0, y: 1, z: 0 } }
  const turn = wallTurn(wall, { x: 1, y: 0, z: 0 }, side)
  expect(new Vector3(0, 0, 1).applyQuaternion(turn).distanceTo(new Vector3(side, 0, 0))).toBeCloseTo(0)
  expect(new Vector3(0, 1, 0).applyQuaternion(turn).distanceTo(new Vector3(0, 1, 0))).toBeCloseTo(0)
})
