import type { Matrix4 } from 'three'
import type { ArcTable } from '@/track/arcLength'
import type { TourObstacle } from '@/track/introTour'
import type { HeightFunction } from '@/utils/terrainNoise'
import { pose } from '../../shared/paintedParts'
import { trackFrameAt } from '../../shared/trackClearance'
import type { StoneBlock } from './pyramidStone'

/** The city the desert buried (#2509): one minaret, wide and low for a rooftop, down both sides of the flats' slalom and the final lift. */
export const MINARET: readonly StoneBlock[] = [
  { pos: [0, 60, 0], size: [60, 480, 60] },
  { pos: [0, 306, 0], size: [88, 14, 88] },
  { pos: [0, 340, 0], size: [42, 56, 42] },
  { pos: [0, 376, 0], size: [58, 24, 58] },
]

/** Each: share of the ride, distance right of the rails, width and height. The last three stand behind the sinkhole, for the final lift to look at. */
const PLAN: readonly (readonly [at: number, side: number, wide: number, high: number])[] = [
  [0.82, -500, 1, 1],
  [0.87, 800, 2, 1],
  [0.88, -600, 2, 1],
  [0.92, -700, 2, 1],
  [0.93, -1000, 2, 1.5],
  [0.95, -900, 2, 1.5],
]

/** Where the Giant Scorpion is (`GiantScorpion.tsx` sets it); nowhere, `x` infinite, while it isn't in the level. */
export const PLOUGHING = { x: Infinity, z: 0 }

/** Where each tower stands (its foot's XZ is the matrix's own), turned any way: by `side` radians. */
export function layoutCity(groundFn: HeightFunction, track: ArcTable): Matrix4[] {
  return PLAN.map(([at, side, wide, high]) => {
    const f = trackFrameAt(track, at * track.length)
    const x = f.x - f.tz * side
    const z = f.z + f.tx * side
    return pose([x, groundFn(x, z), z], [0, side, 0], [wide, high, wide])
  })
}

/** `MINARET`'s reach from its middle at its widest course, and its top (`city.test.ts` holds them to it). */
export const MINARET_RADIUS = 62.3
export const MINARET_TOP = 388

/** The towers as the intro's tour keeps clear of them; they turn about the vertical only. */
export function cityObstacles(towers: readonly Matrix4[]): TourObstacle[] {
  return towers.map(({ elements: e }) => ({ x: e[12], z: e[14], r: MINARET_RADIUS * Math.hypot(e[0], e[2]), top: e[13] + MINARET_TOP * e[5] }))
}
