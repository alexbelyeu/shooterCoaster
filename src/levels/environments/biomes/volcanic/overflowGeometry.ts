import * as THREE from 'three'
import type { HeightFunction } from '@/utils/terrainNoise'
import { VOLCANO, coneRadius } from '../../volcanoGeometry'
import { OVERFLOW } from './overflow'

/** The Overflow's geometry (#1386): the lava sheet over the plain and the flows down the volcano's flanks. Callers dispose. */

/** The sheet's grid cell (units): ~the drawn terrain's (94), so its shore fade follows the ground. */
const SHEET_CELL = 120
/** Ground samples per cell edge when deciding whether the lava ever shows in a cell. */
const CELL_SAMPLES = 3
/** One crust cell across per this many units, the rivers' scale (their channels are ~120 wide). */
const SHEET_UV = 120

/**
 * One flat sheet at y 0 over the terrain (`size` square round the origin; the Overflow raises it to its level), with only
 * the cells somewhere under the full lake's level: the plain's low ground, never the hills. `aGround` is the drawn ground
 * under each vertex, which the lava shader's `sheet` crusts and fades toward.
 */
export function createOverflowSheet(groundFn: HeightFunction, size: number): THREE.BufferGeometry {
  const cells = Math.round(size / SHEET_CELL)
  const cell = size / cells
  const side = cells + 1
  const half = size / 2
  const position = new Float32Array(side * side * 3)
  const uv = new Float32Array(side * side * 2)
  const ground = new Float32Array(side * side)
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const k = j * side + i
      const x = -half + i * cell
      const z = -half + j * cell
      position[k * 3] = x
      position[k * 3 + 2] = z
      uv[k * 2] = x / SHEET_UV
      uv[k * 2 + 1] = z / SHEET_UV
      ground[k] = groundFn(x, z)
    }
  }
  const index: number[] = []
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      if (!flooded(groundFn, -half + i * cell, -half + j * cell, cell)) continue
      const a = j * side + i
      index.push(a, a + side, a + 1, a + 1, a + side, a + side + 1)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geo.setAttribute('aGround', new THREE.BufferAttribute(ground, 1))
  geo.setIndex(index)
  // Its bounds are the lake's at any level: raised by its mesh, from under the plain to the rails.
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), half * Math.SQRT2 + OVERFLOW.high)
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
export const FLOW_ROWS = 48

/**
 * The flows down the flanks in the volcano's frame (base centre at the origin), from the rim to its foot, for the lava
 * shader's `streak` (`uv.y` counts up from the bottom, so it runs downhill). The index runs top row first across every
 * flow, so a draw range of `rows × flowIndexPerRow` pours them all down together.
 */
export function createOverflowFlows(): THREE.BufferGeometry {
  const top = VOLCANO.height - VOLCANO.rimTube * 0.5
  const cols = FLOW_ANGLES.length
  const positions = new Float32Array(cols * (FLOW_ROWS + 1) * 2 * 3)
  const uvs = new Float32Array(cols * (FLOW_ROWS + 1) * 2 * 2)
  FLOW_ANGLES.forEach((angle, f) => {
    let v = 0
    let prevX = 0, prevY = 0, prevZ = 0
    for (let i = 0; i <= FLOW_ROWS; i++) {
      const u = i / FLOW_ROWS // 0 = foot, 1 = rim
      const y = top * u
      const r = coneRadius(y) + FLOW_LIFT
      const a = angle + Math.sin(u * 6 + angle * 5) * 0.03
      const halfAngle = (FLOW_WIDTH * (0.6 + 0.4 * u)) / 2 / r
      const cx = Math.cos(a) * r, cz = Math.sin(a) * r
      if (i > 0) v += Math.hypot(cx - prevX, y - prevY, cz - prevZ) / FLOW_WIDTH
      prevX = cx; prevY = y; prevZ = cz
      const k = (f * (FLOW_ROWS + 1) + i) * 2
      positions.set([Math.cos(a - halfAngle) * r, y, Math.sin(a - halfAngle) * r, Math.cos(a + halfAngle) * r, y, Math.sin(a + halfAngle) * r], k * 3)
      uvs.set([0, v, 1, v], k * 2)
    }
  })
  const index: number[] = []
  for (let row = FLOW_ROWS - 1; row >= 0; row--) {
    for (let f = 0; f < cols; f++) {
      const b = (f * (FLOW_ROWS + 1) + row) * 2
      index.push(b, b + 2, b + 1, b + 1, b + 2, b + 3)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geo.setIndex(index)
  geo.computeBoundingSphere()
  geo.setDrawRange(0, 0)
  return geo
}

/** Index entries per row of every flow, for the draw range that pours them. */
export const flowIndexPerRow = FLOW_ANGLES.length * 6
