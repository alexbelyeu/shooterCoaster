import type { Matrix4 } from 'three'
import type { ArcTable } from '@/track/arcLength'
import type { TourObstacle } from '@/track/introTour'
import type { HeightFunction } from '@/utils/terrainNoise'
import { pose } from '../../shared/paintedParts'
import { buildTrackIndex, trackFrameAt } from '../../shared/trackClearance'
import { createRng } from '@/utils/rng'
import { offSinkhole } from '@/entities/bosses/scorpionSinkhole'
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

/** A house of the city's (#2902): buried to its lamplit windows (`chainLight.ts`), a hut with a door on its flat roof. */
export const HOUSE: readonly StoneBlock[] = [
  { pos: [0, -20, 0], size: [64, 96, 48] },
  { pos: [14, 40, 0], size: [32, 24, 32] },
]
/** A house's circle in plan, at scale 1. */
export const HOUSE_RADIUS = 40
/** How far down a house lies until its milestone. */
export const HOUSE_DOWN = 90

/** Where the streets run: the stretch of the ride, and the houses' distances from the rails on either side. */
const STREETS = { from: 0.62, to: 0.96, plots: 64, sides: [-420, -290, -160, 160, 290, 420] } as const

/** The houses the desert buried, in streets along the rails from the esses to the end, clear of the track and of `obstacles`. */
export function layoutHouses(groundFn: HeightFunction, track: ArcTable, obstacles: readonly { x: number; z: number; r: number }[]): Matrix4[] {
  const rng = createRng(2902)
  const index = buildTrackIndex(track)
  const out: Matrix4[] = []
  for (let i = 0; i < STREETS.plots; i++) {
    for (const lane of STREETS.sides) {
      const f = trackFrameAt(track, (STREETS.from + ((STREETS.to - STREETS.from) * (i + 0.5 * rng())) / STREETS.plots) * track.length)
      const side = lane + 40 * (rng() - 0.5)
      const x = f.x - f.tz * side
      const z = f.z + f.tx * side
      const size = 0.75 + 0.3 * rng()
      const yaw = Math.atan2(f.tx, f.tz) + 0.3 * (rng() - 0.5)
      const r = HOUSE_RADIUS * size
      if (rng() < 0.4 || index.near(x, z, r + 45) || !offSinkhole({ x, z })) continue
      if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r)) continue
      if (out.some(({ elements: e }) => Math.hypot(e[12] - x, e[14] - z) < 2 * HOUSE_RADIUS + 10)) continue
      out.push(pose([x, groundFn(x, z), z], [0.2 * (rng() - 0.5), yaw, 0.2 * (rng() - 0.5)], [size, size, size]))
    }
  }
  return out
}

const MINARET_RADIUS = Math.max(...MINARET.map(({ size }) => Math.hypot(size[0], size[2]) / 2))
const MINARET_TOP = Math.max(...MINARET.map(({ pos, size }) => pos[1] + size[1] / 2))

/** The towers as the intro's tour keeps clear of them. */
export function cityObstacles(towers: readonly Matrix4[]): TourObstacle[] {
  return towers.map(({ elements: e }) => ({ x: e[12], z: e[14], r: MINARET_RADIUS * Math.hypot(e[0], e[1], e[2]), top: e[13] + MINARET_TOP * e[5] }))
}
