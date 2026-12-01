import type { ArcTable } from '@/track/arcLength'
import { CLIFF, FALLS } from './config'

// The waterfall's curtain (#1224), pure: the sheet thrown off the cliff's lip in an arc round it, wide enough that level 8's
// ride passes behind it, in through the falling water and out again.

/**
 * The sheet: its radius from the cliff's centre at the lip and where it lands (water thrown out off the lip), the bearing
 * its arc is centred on and its half-span either side. `chord` is how far from the cliff's centre the ride's straight
 * runs behind it (`jungleTrack.ts`), east, nearest the cliff a little east of south: the arc spans from the cliff's face
 * (`FALLS.yaw`) round past south.
 */
export const CURTAIN = {
  lip: CLIFF.radius + 20,
  foot: CLIFF.radius + 110,
  bearing: -10 * (Math.PI / 180),
  halfSpan: 58 * (Math.PI / 180),
  chord: 240,
} as const

/** The sheet's radius from the cliff's centre `h` over the pool's ground: out from the lip, falling away as it drops. */
export function curtainRadius(h: number): number {
  const v = Math.min(1, Math.max(0, h / FALLS.drop)) // 1 at the lip
  return CURTAIN.lip + (CURTAIN.foot - CURTAIN.lip) * (1 - v) ** 2
}

/** The bearing of `x, z` from the cliff's centre, relative to the arc's own (−π … π). */
function offBearing(x: number, z: number): number {
  const a = Math.atan2(x - CLIFF.x, z - CLIFF.z) - CURTAIN.bearing
  return Math.atan2(Math.sin(a), Math.cos(a))
}

/** How far `x, y, z` is outside the sheet (negative: between it and the cliff), within its span; NaN outside the span. */
function outsideSheet(x: number, y: number, z: number): number {
  if (Math.abs(offBearing(x, z)) > CURTAIN.halfSpan) return Number.NaN
  return Math.hypot(x - CLIFF.x, z - CLIFF.z) - curtainRadius(y - FALLS.ground)
}

/**
 * Where the ride goes through the curtain: each sample index whose step crosses the sheet inside its span, in ride order,
 * with which way (`in`: from outside to behind it).
 */
export function curtainCrossings(track: ArcTable): { index: number; in: boolean }[] {
  const out: { index: number; in: boolean }[] = []
  let was = outsideSheet(track.x[0], track.y[0], track.z[0])
  for (let i = 1; i < track.count; i++) {
    const now = outsideSheet(track.x[i], track.y[i], track.z[i])
    if (Number.isFinite(was) && Number.isFinite(now) && Math.sign(was) !== Math.sign(now)) out.push({ index: i, in: now < 0 })
    was = now
  }
  return out
}
