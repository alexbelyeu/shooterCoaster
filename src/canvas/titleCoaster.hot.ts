/** The title coaster's per-frame geometry: its two loops' centrelines and the train's place on them (`titleCoaster.ts` builds the rides). */
import type * as THREE from 'three'
import type { ArcTable } from '@/track/arcLength'
import { tAtLoopDistance } from '@/track/arcLength.hot'
import { smoothstep } from '@/utils/ease'
import type { Vec3 } from './titleCamera.hot'
import type { TitleLoop } from './titleCoaster'

/** Loop radius: outside the tents (r 120, 18 wide) and inside the orbit camera (r 180). */
export const TRACK_RADIUS = 152
const RADIUS_WOBBLE = 6
const BASE_HEIGHT = 27

/** The hero loop's centreline at t in [0, 1], into `out`. */
export function mainLoopPoint(t: number, out: THREE.Vector3): THREE.Vector3 {
  const a = t * Math.PI * 2
  const r = TRACK_RADIUS + RADIUS_WOBBLE * Math.sin(3 * a + 0.4)
  const y = BASE_HEIGHT + 12 * Math.sin(2 * a + 0.6) + 6 * Math.sin(5 * a + 1)
  return out.set(Math.cos(a) * r, y, Math.sin(a) * r)
}

const CROSSING_CENTRE = { x: -190, z: -170 }
const CROSSING_RADII = { x: 115, z: 95 }
/**
 * Low (y 13) wherever it runs inside r 215: under the hero loop's hill, the orbit camera and the
 * tracking shot over the boulevard (r 205); its hills rise out past the midway (titlePark.test.ts).
 */
const CROSSING_LOW_Y = 13
const CROSSING_HILLS_FROM_R = 215
const CROSSING_HILLS_TO_R = 265

/** The crossing loop's centreline at t in [0, 1], into `out`. */
export function crossingLoopPoint(t: number, out: THREE.Vector3): THREE.Vector3 {
  const a = t * Math.PI * 2
  const x = CROSSING_CENTRE.x + Math.cos(a) * CROSSING_RADII.x
  const z = CROSSING_CENTRE.z + Math.sin(a) * CROSSING_RADII.z
  const hills = 18 + 8 * Math.sin(3 * a + 1)
  return out.set(x, CROSSING_LOW_Y + hills * smoothstep((Math.hypot(x, z) - CROSSING_HILLS_FROM_R) / (CROSSING_HILLS_TO_R - CROSSING_HILLS_FROM_R)), z)
}

/** A loop's unit tangent at t, into `out` (`p1`, `p2` are scratch). */
export function loopTangentAt(
  trackPoint: TitleLoop['point'], t: number, p1: THREE.Vector3, p2: THREE.Vector3, out: THREE.Vector3,
): THREE.Vector3 {
  const d = 1e-4
  trackPoint(t + d, p2)
  trackPoint(t - d, p1)
  return out.copy(p2).sub(p1).normalize()
}

/**
 * Arc distance of the lead car at `time` seconds since the title appeared: `times` holds the seconds to each of its
 * evenly spaced (`ds` apart) samples round one lap from `startDist`, the last one the lap's.
 */
export function leadDistanceAt(times: Float64Array, ds: number, startDist: number, length: number, time: number): number {
  const samples = times.length - 1
  const lapS = times[samples]
  const lt = ((time % lapS) + lapS) % lapS
  let lo = 0
  let hi = samples
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (times[mid] <= lt) lo = mid
    else hi = mid
  }
  const f = (lt - times[lo]) / (times[hi] - times[lo])
  return startDist + (lo + f) * ds + Math.floor(time / lapS) * length
}

/** A loop's centreline at arc distance `dist` (any distance: wraps), into `out` (`p` is scratch). */
export function loopPointAt(
  trackPoint: TitleLoop['point'], table: ArcTable, dist: number, p: THREE.Vector3, out: Vec3,
): Vec3 {
  trackPoint(tAtLoopDistance(table, dist), p)
  out[0] = p.x
  out[1] = p.y
  out[2] = p.z
  return out
}
