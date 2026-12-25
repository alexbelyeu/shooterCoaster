/** Where a shot that misses meets the world (#2647): the ground as drawn, or the water, lava or cloud over it. Pure. */
import { hitWidthOn, segmentHitAt, type SegmentBullet, type SegmentTarget, type Vec3Like } from './bulletMotion.hot'
import type { HeightFunction } from '@/utils/terrainNoise'

/** Ground samples along a bullet's step are at most this far apart, world units: far under the terrain mesh's ~50-unit cells. */
const SAMPLE_STEP = 10
/** A crossing is halved down to about a hundredth of a unit. */
const HALVINGS = 10
/** Past this a puff is a speck: a bullet no longer looks for the ground. */
export const MISS_REACH = 1200
/** A bullet meeting the ground with a target this close ahead (a scorpion's feet, an enemy half behind a crest) flies on to it: no puff. */
export const TARGET_AHEAD = 300

type AheadTarget = Pick<SegmentTarget, 'kind' | 'weakPoint' | 'radiusSq' | 'getPosition'>

/**
 * Whether the segment a→b goes down through the surface, the higher of `ground` and `level`; the crossing goes to `out`.
 * A segment that starts below meets nothing until it has come out: only the way down counts.
 */
export function meetsGround(a: Vec3Like, b: Vec3Like, ground: HeightFunction, level: HeightFunction, out: Vec3Like): boolean {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const dz = b.z - a.z
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / SAMPLE_STEP))
  let above = a.y > Math.max(level(a.x, a.z), ground(a.x, a.z))
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const x = a.x + dx * t
    const z = a.z + dz * t
    const clear = a.y + dy * t > Math.max(level(x, z), ground(x, z))
    if (above && !clear) {
      let lo = t - 1 / steps
      let hi = t
      for (let k = 0; k < HALVINGS; k++) {
        const mid = (lo + hi) / 2
        const mx = a.x + dx * mid
        const mz = a.z + dz * mid
        if (a.y + dy * mid > Math.max(level(mx, mz), ground(mx, mz))) lo = mid
        else hi = mid
      }
      out.x = a.x + dx * lo
      out.y = a.y + dy * lo
      out.z = a.z + dz * lo
      return true
    }
    above = clear
  }
  return false
}

/** Whether a target the bullet would hit, as wide as its gun makes it (`collideSegment`), stands on its line within `TARGET_AHEAD` of `from`. */
export function targetAhead(from: Vec3Like, dir: Vec3Like, targets: readonly AheadTarget[], hitScale: number, weapon?: SegmentBullet<unknown>['weapon']): boolean {
  for (let i = 0; i < targets.length; i++) {
    const c = targets[i].getPosition()
    const width = hitScale * hitWidthOn(targets[i], weapon)
    if (segmentHitAt(
      from.x, from.y, from.z,
      from.x + dir.x * TARGET_AHEAD, from.y + dir.y * TARGET_AHEAD, from.z + dir.z * TARGET_AHEAD,
      c.x, c.y, c.z, targets[i].radiusSq * width * width,
    ) >= 0) return true
  }
  return false
}
