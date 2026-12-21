import * as THREE from 'three'
import { createRng } from '@/utils/rng'
import { HARD, SOFT, toGeometry } from './mesaRock'

// The walls and roof of the Pyramid's passage, hewn through the mesas' sandstone (#2209): soft strata cut back behind hard
// ones, unlit, with the torches' light baked in (the dark section dims every light). In the Pyramid's frame.

/** How far behind the passage's `width` and `height` the soft strata are cut; the stone round the passage starts past it. */
export const PASSAGE_RELIEF = 6

const STRATA = 8
const ROOF_BAYS = 4
/** Along the passage, units a column of facets. */
const COLUMN = 19
/** The torches' light halves this far off. */
const REACH = 26
const AMBIENT = 0.07

/** `torches`: xyz triples, as `Pyramid.tsx` draws them. */
export function buildPassageRock(length: number, width: number, height: number, floor: number, torches: ArrayLike<number>): THREE.BufferGeometry {
  const rng = createRng(47)
  const wall = Array.from({ length: STRATA }, (_, k) => (k % 2 ? 0.65 : 0) + rng() * 0.35)
  /** Each band's hardness, from one wall's foot over the roof to the other's. */
  const bands = [...wall, ...Array.from({ length: ROOF_BAYS }, (_, k) => (k % 2 ? 0.7 : 0.3)), ...[...wall].reverse()]

  /** Edge `e` (0 or 1) of band `k`, cut back by `cut`. */
  const point = (x: number, k: number, e: number, cut: number) => {
    const bay = k - STRATA
    if (bay >= 0 && bay < ROOF_BAYS) return new THREE.Vector3(x, floor + height + cut, ((bay + e) / ROOF_BAYS - 0.5) * width)
    const right = bay >= 0
    const y = right ? bands.length - k - e : k + e
    return new THREE.Vector3(x, floor + (y / STRATA) * height, (right ? 1 : -1) * (width / 2 + cut))
  }
  // Two rails a band, so the step between two bands is a ledge the torches light or shade. At each door one more column
  // turns out to meet the stone round the passage.
  const columns = Math.round(length / COLUMN)
  const grid = Array.from({ length: columns + 3 }, (_, i) => {
    const x = (THREE.MathUtils.clamp((i - 1) / columns, 0, 1) - 0.5) * length
    const door = i === 0 || i === columns + 2
    return bands.flatMap((hard, k) => {
      const cut = door ? 1 : THREE.MathUtils.clamp((1 - hard) * 0.8 + 0.2 * Math.sin(x * 0.045 + k * 1.9) + (rng() - 0.5) * 0.35, 0, 1)
      return [0, 1].map((e) => point(x, k, e, cut * PASSAGE_RELIEF))
    })
  })

  const pos: number[] = []
  const col: number[] = []
  const stone = new THREE.Color()
  const normal = new THREE.Vector3()
  const v = new THREE.Vector3()
  const face = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    normal.subVectors(b, a).cross(v.subVectors(c, a)).normalize()
    for (const p of [a, b, c]) {
      let light = AMBIENT
      for (let t = 0; t < torches.length; t += 3) {
        const d = v.fromArray(torches, t).sub(p).length()
        light += Math.max(0, normal.dot(v) / d) / (1 + (d / REACH) ** 2)
      }
      pos.push(p.x, p.y, p.z)
      // Torchlight is warm
      col.push(stone.r * light, stone.g * light * 0.72, stone.b * light * 0.42)
    }
  }
  for (let i = 0; i + 1 < grid.length; i++) {
    for (let k = 0; k + 1 < bands.length * 2; k++) {
      stone.copy(SOFT).lerp(HARD, bands[k >> 1] * 0.85).multiplyScalar(0.85 + rng() * 0.3)
      face(grid[i][k], grid[i + 1][k], grid[i][k + 1])
      face(grid[i][k + 1], grid[i + 1][k], grid[i + 1][k + 1])
    }
  }
  return toGeometry(pos, col)
}
