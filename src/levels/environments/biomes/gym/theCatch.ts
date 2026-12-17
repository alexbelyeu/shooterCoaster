/** Level 6's catch (#1393): where the falling climber and the quickdraw are, and the window to shoot it; the pose is in `theCatch.hot.ts`. */
import type { ArcTable } from '@/track/arcLength'
import type { RidePlan } from '@/track/rideV2'
import { planDistance } from '@/track/rideV2.hot'
import type { WallSurface } from '@/types/level'

export const CATCH = {
  /** The ride plan's second the climber peels off (the level timer reads ~1.5 s more): the car on its climb up Alaska, the climber at its top ahead of it. */
  at: 23.5,
  /** A run that starts this many plan seconds past `at` never opens the catch. */
  lateS: 1,
  /** Seconds from peeling off to the auto-belay taking them: the quickdraw can be shot until then. */
  windowS: 1.5,
  /** Across the wall from the car's line, and above the car's place at `at` (capped at the top, so they stay ahead of the car longest). */
  across: 45,
  above: 600,
  /** The quickdraw this far under the climber's start (negative: over them, the top bolt the rider looks up the wall at). */
  drawBelow: -40,
  /** Off the wall's face: the climber (`WALL_STANDOFF`) and the quickdraw on its bolt. */
  standoff: 11,
  drawStandoff: 5,
  /** The rope from the climber up to the auto-belay's anchor over them, at the wall's top. */
  anchorAbove: 50,
  /** Small, so it is a shot to make; the hit radius a little more than it looks. */
  drawRadius: 5,
  drawHitRadius: 12,
} as const

export const FALLING_WORD = 'Falling!'
export const CAUGHT_WORD = 'Caught!'

export interface Point3 {
  x: number
  y: number
  z: number
}

export interface CatchSite {
  climber: Point3
  quickdraw: Point3
  /** `normal` points out of the wall's face toward the car. */
  up: Point3
  normal: Point3
  right: Point3
  /** How far they can be lowered before their feet are on the mats: the climber's start above the wall's foot. */
  floorDrop: number
  /** Arc distances: the catch opens as the car passes `openS`, and never once it is past `closeS`. */
  openS: number
  closeS: number
}

const dot = (a: Point3, b: Point3) => a.x * b.x + a.y * b.y + a.z * b.z

function normalOf(w: WallSurface): Point3 {
  const { right: r, up: u } = w
  return { x: r.y * u.z - r.z * u.y, y: r.z * u.x - r.x * u.z, z: r.x * u.y - r.y * u.x }
}

/** How far off a wall's face the car may be for that wall to be the one beside it. */
const NEAR_WALL = 300

/** On the climbable wall whose face the car is nearest in front of at `CATCH.at`; null without a plan or such a wall. */
export function catchSite(table: ArcTable, plan: RidePlan | undefined, walls: readonly WallSurface[]): CatchSite | null {
  if (!plan) return null
  const openS = planDistance(plan, CATCH.at)
  let i = 0
  while (i < table.count && table.s[i] < openS) i++
  const p = { x: table.x[i], y: table.y[i], z: table.z[i] }
  let best: { wall: WallSurface; normal: Point3; u: number; v: number } | null = null
  let bestOff = NEAR_WALL
  for (const wall of walls) {
    if (wall.perch) continue
    const rel = { x: p.x - wall.origin.x, y: p.y - wall.origin.y, z: p.z - wall.origin.z }
    const normal = normalOf(wall)
    const u = dot(rel, wall.right)
    const v = dot(rel, wall.up)
    const off = dot(rel, normal)
    if (u < 0 || u > wall.width || v < 0 || v > wall.height || off <= 0 || off >= bestOff) continue
    best = { wall, normal, u, v }
    bestOff = off
  }
  if (!best) return null
  const { wall, normal } = best
  const u = Math.min(wall.width - CATCH.across, best.u + CATCH.across)
  const v = Math.min(wall.height - CATCH.anchorAbove, best.v + CATCH.above)
  const at = (du: number, dv: number, off: number): Point3 => ({
    x: wall.origin.x + wall.right.x * du + wall.up.x * dv + normal.x * off,
    y: wall.origin.y + wall.right.y * du + wall.up.y * dv + normal.y * off,
    z: wall.origin.z + wall.right.z * du + wall.up.z * dv + normal.z * off,
  })
  return {
    climber: at(u, v, CATCH.standoff),
    quickdraw: at(u, v - CATCH.drawBelow, CATCH.drawStandoff),
    up: { ...wall.up },
    normal,
    right: { ...wall.right },
    floorDrop: v,
    openS,
    closeS: planDistance(plan, CATCH.at + CATCH.lateS),
  }
}

/** Where the catch is, `sinceFall` s after they peel off, caught `caughtAt` s after it (NaN: not caught). */
export type CatchStage = 'waiting' | 'falling' | 'caught' | 'lowered'

export function catchStage(sinceFall: number, caughtAt: number): CatchStage {
  if (sinceFall < 0) return 'waiting'
  if (caughtAt <= sinceFall) return 'caught'
  return sinceFall < CATCH.windowS ? 'falling' : 'lowered'
}

/** Whether a shot on the quickdraw `sinceFall` s after they peel off catches them. */
export function canCatch(sinceFall: number): boolean {
  return sinceFall >= 0 && sinceFall < CATCH.windowS
}
