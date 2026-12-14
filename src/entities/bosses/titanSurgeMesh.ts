import * as THREE from 'three'
import { PROFILE_ROWS, SURGE, wavePoint, type Point3 } from './titanSurge.hot'

/** Columns across the surge; rows are its cross-section's (`PROFILE_ROWS`). */
const COLS = 25
/** uv.y over the cross-section, back to lip, so the lava's crust cells stay about round over its width (the shader flows to lower uv.y). */
const UV_ALONG = 0.5
const _p: Point3 = { x: 0, y: 0, z: 0 }

/** The surge's one mesh (#1389): a grid over its cross-section, its vertices moved on game time by `shapeSurge`. */
export function createSurgeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry()
  const uv = new Float32Array(COLS * PROFILE_ROWS * 2)
  const index: number[] = []
  for (let r = 0; r < PROFILE_ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c
      uv[i * 2] = c / (COLS - 1)
      uv[i * 2 + 1] = ((PROFILE_ROWS - 1 - r) / (PROFILE_ROWS - 1)) * UV_ALONG
      if (r > 0 && c > 0) index.push(i - COLS - 1, i - COLS, i, i - COLS - 1, i, i - 1)
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COLS * PROFILE_ROWS * 3), 3).setUsage(THREE.DynamicDrawUsage))
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geo.setIndex(index)
  shapeSurge(geo, SURGE.crest, 0)
  // Its vertices move every frame: one sphere round every shape it takes.
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), SURGE.width)
  return geo
}

/** Its shape at `crest` height and `t` game seconds (`wavePoint`). */
export function shapeSurge(geo: THREE.BufferGeometry, crest: number, t: number): void {
  const attr = geo.attributes.position as THREE.BufferAttribute
  const a = attr.array as Float32Array
  for (let r = 0; r < PROFILE_ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      wavePoint(_p, -1 + (2 * c) / (COLS - 1), r, crest, t)
      const i = (r * COLS + c) * 3
      a[i] = _p.x
      a[i + 1] = _p.y
      a[i + 2] = _p.z
    }
  }
  attr.needsUpdate = true
}
