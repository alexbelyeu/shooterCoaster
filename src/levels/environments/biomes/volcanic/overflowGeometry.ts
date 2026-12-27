import * as THREE from 'three'
import type { HeightFunction } from '@/utils/terrainNoise'
import { STREAK_ROWS, coneRibbons } from '../../volcanoGeometry'
import { OVERFLOW } from './overflow'

/** The Overflow's geometry (#1386): the lava sheet over the plain and the flows down the volcano's flanks. Callers dispose. */

/** The sheet's grid cell (units): ~the drawn terrain's (94), so its shore fade follows the ground. */
const SHEET_CELL = 120
/** Ground samples per cell edge when deciding whether the lava ever shows in a cell. */
const CELL_SAMPLES = 3
/** One crust cell across per this many units, the rivers' scale (their channels are ~120 wide). */
const SHEET_UV = 120

/** A flat sheet at y 0 with only the cells the full lake ever covers; `aGround` is the drawn ground the shader fades toward. */
export function createOverflowSheet(groundFn: HeightFunction, size: number): THREE.BufferGeometry {
  const cells = Math.round(size / SHEET_CELL)
  const cell = size / cells
  const side = cells + 1
  const half = size / 2
  const geo = new THREE.PlaneGeometry(size, size, cells, cells).rotateX(-Math.PI / 2)
  const { position, uv } = geo.attributes
  const ground = new Float32Array(position.count)
  for (let k = 0; k < position.count; k++) {
    const x = position.getX(k)
    const z = position.getZ(k)
    uv.setXY(k, x / SHEET_UV, z / SHEET_UV)
    ground[k] = groundFn(x, z)
  }
  const index: number[] = []
  // Every grid point but the last of its row and the last row is its cell's corner nearest -x, -z
  for (let a = 0; a < side * cells; a++) {
    if (a % side < cells && flooded(groundFn, position.getX(a), position.getZ(a), cell)) index.push(a, a + side, a + 1, a + 1, a + side, a + side + 1)
  }
  geo.setAttribute('aGround', new THREE.BufferAttribute(ground, 1))
  geo.setIndex(index)
  // Its bounds are the lake's at any level: raised by its mesh, from under the plain to the rails.
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), half * Math.SQRT2 + OVERFLOW.high)
  return geo
}

/** Whether the full lake shows anywhere in the cell at (x, z): the ground under its level at one of its samples. */
function flooded(groundFn: HeightFunction, x: number, z: number, cell: number): boolean {
  for (let a = 0; a <= CELL_SAMPLES; a++) {
    for (let b = 0; b <= CELL_SAMPLES; b++) {
      if (groundFn(x + (a / CELL_SAMPLES) * cell, z + (b / CELL_SAMPLES) * cell) < OVERFLOW.high) return true
    }
  }
  return false
}

/** The flows over the crater's rim, on the side facing the ride, between the standing streaks (`LAVA_STREAKS`) and clear of the holes the track rides through (2.5 out, π in). */
const FLOW_ANGLES = [2.0, 2.95, 3.45] as const
const FLOW_WIDTH = 90
/** Over the cone's facets and the streaks (12): the flows lie on top. */
const FLOW_LIFT = 16
export const FLOW_ROWS = STREAK_ROWS

/** The flows down the flanks in the volcano's frame; the index runs top row first, so a draw range of `rows × flowIndexPerRow` pours them all down together. */
export function createOverflowFlows(): THREE.BufferGeometry {
  const geo = coneRibbons(FLOW_ANGLES.map((angle) => ({ angle, bottomY: 0, width: FLOW_WIDTH })), FLOW_LIFT)
  const index: number[] = []
  for (let row = FLOW_ROWS - 1; row >= 0; row--) {
    for (let f = 0; f < FLOW_ANGLES.length; f++) {
      const b = (f * (FLOW_ROWS + 1) + row) * 2
      index.push(b, b + 2, b + 1, b + 1, b + 2, b + 3)
    }
  }
  geo.setIndex(index)
  geo.computeBoundingSphere()
  geo.setDrawRange(0, 0)
  return geo
}

export const flowIndexPerRow = FLOW_ANGLES.length * 6
