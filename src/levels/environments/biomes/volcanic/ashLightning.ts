import * as THREE from 'three'
import type { SheetTimes } from '../../shared/sheetLightning.hot'
import { mergePainted, strand } from '../../shared/paintedParts'
import { skyGlowDisc } from '../../shared/skyGlow'

/** By night, behind the cone on the climb and behind the golem king, where an upright phone held one picture for up to 8 s (#3191). */
export const ASH_LIGHTNING: readonly (SheetTimes & { x: number; y: number; z: number; radius: number })[] = [
  { x: 5500, y: 4000, z: -1500, radius: 6000, from: 9.2, life: 2.8, rise: 0.6, fall: 0.8 },
  { x: -4500, y: 1800, z: 1700, radius: 4500, from: 26.8, life: 2.8, rise: 0.6, fall: 0.8 },
]

/** Corners down the sheet, clear of the middle, where the cone stands; each fork leaves its bolt at a corner. */
const BOLTS: readonly (readonly [x: number, y: number][])[] = [
  [[-0.3, 0.55], [-0.24, 0.36], [-0.31, 0.22], [-0.22, 0.04], [-0.27, -0.14]],
  [[-0.31, 0.22], [-0.4, 0.1], [-0.38, -0.02]],
  [[0.2, 0.5], [0.27, 0.33], [0.2, 0.18], [0.3, 0.02]],
  [[0.27, 0.33], [0.38, 0.24], [0.41, 0.1]],
]

export function ashSheet(): THREE.BufferGeometry {
  const bolts = BOLTS.flatMap((corners) =>
    corners.slice(1).map(([x, y], i) => strand(new THREE.Vector3(...corners[i], 0), new THREE.Vector3(x, y, 0), 0.006, '#fff', 3, 0.7)))
  const disc = skyGlowDisc('#a98cff')
  const light = disc.toNonIndexed().deleteAttribute('uv')
  disc.dispose()
  return mergePainted([light, ...bolts])
}
