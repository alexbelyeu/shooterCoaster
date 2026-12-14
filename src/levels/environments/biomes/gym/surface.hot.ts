import { HALL, PIECES, PIT, floorAt } from './blockout'
import { PATHS } from './floorPaths'
import { GYM_SCALE } from './scale'

/** The top of whatever lies on the gym's bare floor (`gymFloor`): its mats, which the shadows and the ground enemies stand on (#1751). */

const DEG = Math.PI / 180

const MATS: { x: number; z: number; hw: number; hd: number; cos: number; sin: number; top: number }[] = []
for (const p of PIECES) {
  if (p.kind !== 'pad') continue
  MATS.push({ x: p.x, z: p.z, hw: p.w / 2, hd: p.d / 2, cos: Math.cos(p.rot * DEG), sin: Math.sin(p.rot * DEG), top: p.base + p.thick })
}

function onWalkway(x: number, z: number): boolean {
  for (const r of PATHS) if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) return true
  return false
}

/** The surface at a blockout x/z (m): the floor, the top of the mats over it, or a walkway at floor level. */
export function standingSurfaceAt(x: number, z: number): number {
  const floor = floorAt(x, z)
  if (floor < 0) return floor + PIT.mats
  if (onWalkway(x, z)) return floor
  let y = floor
  for (const m of MATS) {
    const dx = x - m.x
    const dz = z - m.z
    if (Math.abs(dx * m.cos - dz * m.sin) <= m.hw && Math.abs(dx * m.sin + dz * m.cos) <= m.hd) y = Math.max(y, m.top)
  }
  return y
}

/** `standingSurfaceAt` at a world x/z, in world units. */
export function gymSurface(x: number, z: number): number {
  return standingSurfaceAt(x / GYM_SCALE + HALL.w / 2, z / GYM_SCALE + HALL.d / 2) * GYM_SCALE
}
