import * as THREE from 'three'
import type { HeightFunction } from '@/utils/terrainNoise'
import { RIVER_CONFIGS, RIVER_SEGMENTS, riverRow } from './lavaRiverPaths'

/** Vertices across a channel: enough rows of quads that the cross-section bends with the ground. */
export const RIVER_COLUMNS = 6
/** Height over the drawn ground; the channel's material also has a polygon offset. */
const LIFT = 1.5
/** Ground samples per quad edge when lifting a quad over the drawn terrain. */
const QUAD_SAMPLES = 4

/**
 * Lava rivers draped on the terrain as drawn (`groundFn`): a grid of RIVER_COLUMNS quads across
 * each river, every vertex LIFT over the ground, then each quad raised by its worst deficit
 * against the ground inside it (the drawn terrain folds along its own grid, which the quads don't
 * share). UVs as `createLavaMaterial` expects. Caller disposes.
 */
export function createLavaRiverGeometries(groundFn: HeightFunction): THREE.BufferGeometry[] {
  const cols = RIVER_COLUMNS + 1
  return RIVER_CONFIGS.map(cfg => {
    const count = (RIVER_SEGMENTS + 1) * cols
    const geo = new THREE.PlaneGeometry(1, 1, RIVER_COLUMNS, RIVER_SEGMENTS)
    const position = geo.attributes.position.array
    const width = cfg.halfWidth * 2
    let v = 0
    let prevX = 0, prevZ = 0
    for (let i = 0; i <= RIVER_SEGMENTS; i++) {
      const { cx, cz, px, pz } = riverRow(cfg, i)
      if (i > 0) v += Math.hypot(cx - prevX, cz - prevZ) / width
      prevX = cx; prevZ = cz
      for (let j = 0; j < cols; j++) {
        const u = j / RIVER_COLUMNS
        const off = (u - 0.5) * width
        const x = cx + px * off
        const z = cz + pz * off
        const k = i * cols + j
        geo.attributes.position.setXYZ(k, x, groundFn(x, z) + LIFT, z)
        geo.attributes.uv.setY(k, v)
      }
    }

    const lift = new Float32Array(count)
    const p = (k: number, c: number) => position[k * 3 + c]
    for (let i = 0; i < RIVER_SEGMENTS; i++) {
      for (let j = 0; j < RIVER_COLUMNS; j++) {
        const a = i * cols + j
        const b = a + 1
        const d = a + cols
        const e = d + 1
        // Each triangle's corners rise by its worst deficit against the drawn ground, sampled over it.
        for (const [o, m, n] of [[a, b, d], [e, d, b]]) {
          let low = 0
          for (let q = 0; q <= QUAD_SAMPLES; q++) {
            for (let s = 0; s <= QUAD_SAMPLES - q; s++) {
              const at = (c: number) => p(o, c) + (s / QUAD_SAMPLES) * (p(m, c) - p(o, c)) + (q / QUAD_SAMPLES) * (p(n, c) - p(o, c))
              low = Math.max(low, groundFn(at(0), at(2)) + LIFT - at(1))
            }
          }
          for (const k of [o, m, n]) lift[k] = Math.max(lift[k], low)
        }
      }
    }
    for (let k = 0; k < count; k++) position[k * 3 + 1] += lift[k]

    return geo
  })
}
