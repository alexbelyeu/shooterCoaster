/**
 * The Golden Blimp over the ground (#1737): the terrain is sampled under each low point of what it draws, not under its
 * origin, which sits off the hull's tail.
 */
import type { HeightFunction as Ground } from '@/utils/terrainNoise'
import { BLIMP_LAYOUT, blimpHullRadius } from './bossSpecs'
import { BLIMP_WEAVE, weaveAcross, weaveUp } from './blimpMotion.hot'
import { BLIMP_HANDOFF } from './blimpTow.hot'

export const BLIMP_HOVER = {
  /** It rides with the coaster, `ahead` of the eye (a fixed boss would be behind the rider within seconds), crossing `side` each way over `crossSeconds`. */
  ahead: 760,
  above: 170,
  side: 340,
  crossSeconds: 24,
  /** Its height eases to the anchor's over this; across, it holds the anchor. */
  followTau: 1.2,
} as const

export const BLIMP_FLOOR = {
  /** The least gap under its lowest point while it flies, units. */
  clearance: 41,
  /** Its hover keeps the lowest point this high before the weave dips it, so the weave seldom meets the floor. */
  air: BLIMP_WEAVE.up + 70,
  /** It also clears the ground this many seconds along its way, so it climbs before a rise rather than into it. */
  lead: 0.8,
} as const

export interface BlimpPose {
  x: number
  z: number
  /** Its local x in the world (`root.rotation.y`): the rider's right, so it flies broadside. */
  rx: number
  rz: number
  pitch: number
  roll: number
  /** `root.scale.y`: 1 aloft, less as it deflates on the ground. */
  squash: number
  /** Its weak points' hp, its towed balloons' first: the popped ones hang under it no more. */
  hp: readonly number[]
}

const { hullX, hullRx, hullR, gondolaY, cells, balloons } = BLIMP_LAYOUT
/** Sizes from blimpAssets' geometry (and `BALLOON_GEO` at `balloonScale` with its bob): keep them in step with it. */
const KEEL = gondolaY - 43
const GONDOLA_TIPS = 85
const GONDOLA_HALF = 62
const BALLOON_HALF = [54, 76] as const
const FIN = 99

/** Local [x, y, z] triplets of its low points: its bunting never hangs under these, nose down as it falls included. */
const HULL_POINTS: number[] = []
for (const x of [hullX - hullRx, hullX - 150, hullX - 80, hullX, hullX + 80, hullX + 150, hullX + hullRx]) HULL_POINTS.push(x, -blimpHullRadius(x), 0)
HULL_POINTS.push(hullX, KEEL, 0)
for (const [x, y] of cells) HULL_POINTS.push(x, y - 30, 0)
for (const s of [-1, 1]) {
  HULL_POINTS.push(hullX, 0, s * hullR, hullX, -hullR * 0.7, s * hullR * 0.7)
  HULL_POINTS.push(hullX + s * GONDOLA_TIPS, gondolaY, 0, hullX + s * (GONDOLA_HALF - 8), KEEL, 0)
  HULL_POINTS.push(hullX + s * GONDOLA_HALF, gondolaY - 24, 25, hullX + s * GONDOLA_HALF, gondolaY - 24, -25)
}
for (const x of [34, 72]) HULL_POINTS.push(x, -FIN, 0, x, 0, FIN, x, 0, -FIN)

const BALLOON_POINTS: number[][] = []
for (const [x, y] of balloons) BALLOON_POINTS.push([x, y - BALLOON_HALF[1], 0, x - BALLOON_HALF[0], y, 0, x + BALLOON_HALF[0], y, 0])

/** The least origin y with every local point in `points` `clearance` over `ground`, turned as three.js turns the root (Euler XYZ). */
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

export function hullFloor(ground: Ground, p: BlimpPose, clearance: number, dx = 0, dz = 0): number {
  let floor = pointsFloor(HULL_POINTS, ground, p, clearance, dx, dz)
  for (let i = 0; i < BALLOON_POINTS.length; i++) if (p.hp[i] > 0) floor = Math.max(floor, pointsFloor(BALLOON_POINTS[i], ground, p, clearance, dx, dz))
  return floor
}

/**
 * The local x the hover crosses the view with: the middle of the towed balloons still up (`hp` in `GOLDEN_BLIMP`'s weak
 * point order, its balloons first), else the hull's tail. Crossing with its tail, the last balloons hung 600 units left of
 * it and the drop's bank into the tow tipped them to the frame's top corner (#2175).
 */
export function balloonsLeftX(hp: readonly number[]): number {
  let sum = 0
  let n = 0
  for (let i = 0; i < balloons.length; i++) {
    if (hp[i] <= 0) continue
    sum += balloons[i][0]
    n++
  }
  return n ? sum / n : 0
}

/** A narrow view centres this far to the hull's side of the last balloon on the line, so it and the next one or two are in it. */
const LINE_END_ASIDE = 90

/**
 * What a narrow view centres on, and any view as it sets the car down (#3024): the far end of the balloons still up, so they are popped along the line towards the
 * hull. On the middle of those left, a player who popped the middle ones first had the outer ones off both its sides.
 * As it settles it is the last balloon itself, clear of the hill left of the track.
 */
export function lineEndX(hp: readonly number[], settling: boolean): number {
  let end = Infinity
  for (let i = 0; i < balloons.length; i++) if (hp[i] > 0) end = Math.min(end, balloons[i][0])
  return end === Infinity ? 0 : settling ? end : end + LINE_END_ASIDE
}

/**
 * Local x the tow centres in the view while balloons are left: halfway from here, between them and the hull, to the middle
 * of those still up (`balloonsLeftX`), so the last ones aren't at the frame's edge as "Hold on!" begins (#2175).
 */
export const BALLOONS_X = -150
/** Then the gondola sits this far beside the rider's line of sight, so the grapple's hook near the car doesn't cover its target (#1889). */
const GONDOLA_ASIDE = 80

/** The local x midway between the outermost of its gas cells and gondola still up; beaten, the side it crashes on. */
function hullPartsX(hp: readonly number[]): number {
  const gondola = hp[balloons.length + cells.length] > 0
  let low = gondola ? hullX : Infinity
  let high = gondola ? hullX : -Infinity
  for (let i = 0; i < cells.length; i++) {
    if (hp[balloons.length + i] <= 0) continue
    low = Math.min(low, cells[i][0])
    high = Math.max(high, cells[i][0])
  }
  return low > high ? hullX - BLIMP_HANDOFF.side : (low + high) / 2
}

/**
 * Local x an upright tablet centres as it settles (#3240), towards the tail so the hull comes down right of the hill: less far
 * once its left cell is gone, or its right one is off the edge.
 */
const LOW_CENTRE = { leftCell: 40, rest: 120 } as const

/**
 * Local x it centres in the view on its tow place. `balloonsX` is its crossing's (`lineEndX` for a narrow view or as
 * it settles), or null with none left; `settling` holds from just before the set-down on: over the hill left of the track
 * the blimp would sit above a wide frame (`BLIMP_HANDOFF`), while a narrow one is tall enough for it but loses its right
 * cell off the edge if the hull stands aside (#3015); `low` is an upright tablet's (`LOW_CENTRE`).
 */
export function towCentre(balloonsX: number | null, narrow: boolean, settling: boolean, hp: readonly number[], low = false): number {
  if (balloonsX !== null) return narrow || settling ? balloonsX : (balloonsX + BALLOONS_X) / 2
  if (!settling) return hullX + GONDOLA_ASIDE
  if (low) return hp[balloons.length] > 0 ? LOW_CENTRE.leftCell : LOW_CENTRE.rest
  return narrow ? hullPartsX(hp) : hullX - BLIMP_HANDOFF.side
}

/**
 * Where it hovers before the tow, `age` s after it arrived, its local x `centre` on the crossing: sets `p`'s place and
 * heading to the anchor's, returns its y.
 */
export function hoverAnchor(p: BlimpPose, ex: number, ey: number, ez: number, hx: number, hz: number, age: number, ground: Ground, centre = 0): number {
  const ahead = BLIMP_HOVER.ahead
  const above = BLIMP_HOVER.above
  const side = BLIMP_HOVER.side
  const crossSeconds = BLIMP_HOVER.crossSeconds
  const across = side * (2 * Math.min(1, age / crossSeconds) - 1) + weaveAcross(age) - centre
  p.rx = -hz
  p.rz = hx
  p.x = ex + hx * ahead + p.rx * across
  p.z = ez + hz * ahead + p.rz * across
  return Math.max(ey + above, hullFloor(ground, p, BLIMP_FLOOR.air)) + weaveUp(age)
}

/**
 * Its y eased towards `target`, then floored `clearance` over the ground where it is and `lead` s along its way: easing
 * towards the floor would lag into a rise.
 */
export function flyHeight(y: number, target: number, k: number, ground: Ground, p: BlimpPose, vx: number, vz: number, clearance: number = BLIMP_FLOOR.clearance): number {
  const lead = BLIMP_FLOOR.lead
  const eased = y + (target - y) * k
  return Math.max(eased, hullFloor(ground, p, clearance), hullFloor(ground, p, clearance, vx * lead, vz * lead))
}
