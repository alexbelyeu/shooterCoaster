/**
 * The Golden Blimp over the ground (#1737): it flies ahead of the rider, crossing the view as it weaves, and its whole
 * footprint (hull, gas cells, gondola and towed balloons) keeps clear of the terrain, sampled under each of its low points
 * rather than at its origin, which sits off the hull's tail.
 */
import { BLIMP_LAYOUT, blimpHullRadius } from './bossSpecs'
import { BLIMP_WEAVE, weaveAcross, weaveUp } from './blimpMotion.hot'

export type Ground = (x: number, z: number) => number

export const BLIMP_HOVER = {
  /** Ahead of the eye and above it, units; it crosses `side` each way over `crossSeconds`. */
  ahead: 760,
  above: 170,
  side: 340,
  crossSeconds: 24,
  /** Its height eases to the anchor's over this; across, it holds the anchor, which the heading already smooths. */
  followTau: 1.2,
} as const

export const BLIMP_FLOOR = {
  /** The least gap under its lowest point while it flies, units. */
  clearance: 40,
  /** Its hover keeps the lowest point this high before the weave dips it, so the weave seldom meets the floor. */
  air: BLIMP_WEAVE.up + 70,
  /** It also clears the ground this many seconds along its way, so it climbs before a rise rather than into it. */
  lead: 0.8,
} as const

/** Where it is and how it is turned: what its footprint's points need from the ground. */
export interface BlimpPose {
  x: number
  z: number
  /** Its local x in the world (`root.rotation.y`): the rider's right, so it flies broadside. */
  rx: number
  rz: number
  /** `root.rotation.x` and `.z`. */
  pitch: number
  roll: number
  /** `root.scale.y`: 1 aloft, less as it deflates on the ground. */
  squash: number
  /** Whether its towed balloons still hang under it. */
  balloons: boolean
}

const { hullX, hullRx, hullR, gondolaY, cells, balloons } = BLIMP_LAYOUT
/** blimpAssets' gondola: its keel's underside, its cones' tips fore and aft, and its box's lower edge. */
const KEEL = gondolaY - 43
const GONDOLA_TIPS = 85
const GONDOLA_HALF = 62
/** blimpAssets' gas cell (half-sizes) and towed balloon (`BALLOON_GEO` at `balloonScale`, with its bob). */
const CELL_HALF = [50, 30] as const
const BALLOON_HALF = [54, 76] as const
/** blimpAssets' hull: its tail fins' span and reach, and the bunting's swags ([x, y]). */
const FIN_X = [34, 72] as const
const FIN = 99
const BUNTING = [[98, -115], [134, -123], [170, -111], [214, -83], [343, -99], [374, -92]] as const

/** Local [x, y, z] triplets of its low points with the balloons gone; the balloons' follow in `BALLOON_POINTS`. Built once. */
export const HULL_POINTS: number[] = []
for (const x of [hullX - hullRx, hullX - 150, hullX - 80, hullX, hullX + 80, hullX + 150, hullX + hullRx]) HULL_POINTS.push(x, -blimpHullRadius(x), 0)
for (const [x, y] of cells) HULL_POINTS.push(x - CELL_HALF[0], y, 0, x, y - CELL_HALF[1], 0, x + CELL_HALF[0], y, 0)
HULL_POINTS.push(hullX, KEEL, 0)
for (const s of [-1, 1]) {
  HULL_POINTS.push(hullX, 0, s * hullR, hullX, -hullR * 0.7, s * hullR * 0.7)
  HULL_POINTS.push(hullX + s * GONDOLA_TIPS, gondolaY, 0, hullX + s * (GONDOLA_HALF - 8), KEEL, 0)
  HULL_POINTS.push(hullX + s * GONDOLA_HALF, gondolaY - 24, 25, hullX + s * GONDOLA_HALF, gondolaY - 24, -25)
}
for (const x of FIN_X) HULL_POINTS.push(x, -FIN, 0, x, 0, FIN, x, 0, -FIN)
for (const [x, y] of BUNTING) HULL_POINTS.push(x, y, 0)

export const BALLOON_POINTS: number[] = []
for (const [x, y] of balloons) BALLOON_POINTS.push(x, y - BALLOON_HALF[1], 0, x - BALLOON_HALF[0], y, 0, x + BALLOON_HALF[0], y, 0)

/**
 * The least y its origin may take for every local point in `points` (triplets) to stand `clearance` over `ground`, the
 * pose moved by (`dx`, `dz`). Turned as three.js turns the root (Euler XYZ: roll, then yaw, then pitch about world x).
 */
export function pointsFloor(points: readonly number[], ground: Ground, p: BlimpPose, clearance: number, dx = 0, dz = 0): number {
  const cr = Math.cos(p.roll)
  const sr = Math.sin(p.roll)
  const cp = Math.cos(p.pitch)
  const sp = Math.sin(p.pitch)
  let floor = -Infinity
  for (let i = 0; i < points.length; i += 3) {
    const ly = points[i + 1] * p.squash
    const lz = points[i + 2]
    const x1 = points[i] * cr - ly * sr
    const y1 = points[i] * sr + ly * cr
    const wx = x1 * p.rx - lz * p.rz
    const wz = x1 * p.rz + lz * p.rx
    const wy = y1 * cp - wz * sp
    floor = Math.max(floor, ground(p.x + dx + wx, p.z + dz + y1 * sp + wz * cp) + clearance - wy)
  }
  return floor
}

/** The least y its origin may take with its whole footprint `clearance` over `ground` (`pointsFloor`). */
export function hullFloor(ground: Ground, p: BlimpPose, clearance: number, dx = 0, dz = 0): number {
  const hull = pointsFloor(HULL_POINTS, ground, p, clearance, dx, dz)
  return p.balloons ? Math.max(hull, pointsFloor(BALLOON_POINTS, ground, p, clearance, dx, dz)) : hull
}

/**
 * Where it hovers before the tow, `age` s after it arrived: `ahead` of the eye along the flat heading (`hx`, `hz`), crossing
 * the view and weaving, `above` the eye or `air` over the ground, whichever is higher, plus the weave's rise and dip. Sets
 * `p`'s place and heading to the anchor's and returns its y.
 */
export function hoverAnchor(p: BlimpPose, ex: number, ey: number, ez: number, hx: number, hz: number, age: number, ground: Ground): number {
  const { ahead, above, side, crossSeconds } = BLIMP_HOVER
  const across = side * (2 * Math.min(1, age / crossSeconds) - 1) + weaveAcross(age)
  p.rx = -hz
  p.rz = hx
  p.x = ex + hx * ahead + p.rx * across
  p.z = ez + hz * ahead + p.rz * across
  return Math.max(ey + above, hullFloor(ground, p, BLIMP_FLOOR.air)) + weaveUp(age)
}

/**
 * Its y this frame: `y` eased (`k`) towards `target`, then floored so its footprint clears the ground where it is and
 * `lead` s along its way (`vx`, `vz`, units a second). Flooring the eased value, not easing towards the floor, means a lag
 * never carries it into a rise.
 */
export function flyHeight(y: number, target: number, k: number, ground: Ground, p: BlimpPose, vx: number, vz: number): number {
  const { clearance, lead } = BLIMP_FLOOR
  const eased = y + (target - y) * k
  return Math.max(eased, hullFloor(ground, p, clearance), hullFloor(ground, p, clearance, vx * lead, vz * lead))
}
