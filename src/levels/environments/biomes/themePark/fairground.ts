import { CatmullRomCurve3, Vector3 } from 'three'
import type { PathRow } from './parkSpec'

// The park the Golden Blimp's fight looks down on (#2907): few and big, and no round, ringed shape, which reads as a target (#2861).

/** A strip through `nodes`, [x, z, half width] in tens of units, `wider` on each side; x rises along it, or it faces down. The floor is 0 at its highest here. */
function strip(nodes: number[][], wider = 0): PathRow[] {
  const points = new CatmullRomCurve3(nodes.map(([x, z, half]) => new Vector3(x, half, z))).getPoints(50)
  // The strip builder joins the last row to the first: closed there.
  return points.map((p, i) => ({ x: p.x * 10, y: 2, z: p.z * 10, nx: 0, nz: 1, half: p.y * 10 + wider, open: i < 50 }))
}

/** Under the last straight, from the midway's end to the final turn. */
const WATERSIDE = [[-32, 21, 0], [-18, 23, 4], [-1, 26, 5], [12, 30, 0]]
export const LAKE = strip(WATERSIDE)

/** The square round the bandstand, a lane from it to the midway's path and one to the path's end, and the lake's shore. */
export const LANES = [
  strip([[-43, 38, 4], [-35, 38, 4]]),
  strip([[-36, 38, 1], [-14, 38, 1], [0, 33, 1]]),
  strip([[-42, 28, 5], [-40, 28, 5]]),
  strip(WATERSIDE, 5),
]
