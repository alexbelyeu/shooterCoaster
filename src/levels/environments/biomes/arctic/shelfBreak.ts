/**
 * Antarctica's mid-run twist (#1384, `mechanics.shelfBreak` on level 4), the cold half, pure: the ice shelf is the flat
 * floor the arctic terrain's ravines cut (`terrainNoise.ts` `BIOME_TERRAIN_CONFIGS.arctic.ravines`: the helix's basin and
 * the Yeti's valley), and at the airtime crest it breaks. The timeline, on level time (`levelTime()`, so a Boss
 * Rush stage starts on broken ice):
 *
 * - **18–27 s, the blizzard builds** (its wave's `weatherPulse`, a long rise to the crest), then blows out.
 * - **27 s, the crack** (`SHELF.crackAt`, the crest's beat) races along `CRACK_PATH`, the shelf's length in `crackS`.
 * - **From ~28 s, the floes**: the sea opens out from the crack (`revealOf`) and the floes (`layFloes`) drift apart on it.
 *
 * The per-frame half is `shelfBreak.hot.ts`.
 */
import { createRng, hashString } from '@/utils/rng'
import { alongSegment, type HeightFunction, type TrackSample } from '@/utils/terrainNoise'
import * as SHELF from './shelf'

/** The crack's line across the shelf, west of the track: the basin under the helix, then north up the valley. */
export const CRACK_PATH = [
  [1640, -1010],
  [1830, -760],
  [1880, 600],
] as const

export const CRACK_LENGTH = Math.hypot(190, 250) + Math.hypot(50, 1360)

/** The shelf's bounds: every ravine's floor and walls (where the sea is drawn), worked out in `shelfBreak.test.ts`. */
export const SHELF_BOUNDS = { minX: 1390, maxX: 2310, minZ: -1290, maxZ: 970 }

export interface Floe {
  x: number
  z: number
  /** Its radius (a 7-sided slab), yaw, and the phase of its drift and tilt. */
  r: number
  yaw: number
  phase: number
  /** The unit direction it drifts once the shelf breaks: away from the crack. */
  dx: number
  dz: number
  /** Units from the crack: the sea reaches it `revealOf` after `splitAt`. */
  fromCrack: number
}

/** Nearest point on the crack's line to (x, z): its distance and the direction from it. */
export function fromCrack(x: number, z: number): { distance: number; dx: number; dz: number } {
  let best = { distance: Infinity, dx: 1, dz: 0 }
  for (let i = 0; i < CRACK_PATH.length - 1; i++) {
    const [ax, az] = CRACK_PATH[i]
    const [bx, bz] = CRACK_PATH[i + 1]
    const lx = bx - ax
    const lz = bz - az
    const u = alongSegment(x, z, ax, az, bx, bz)
    const ox = x - ax - u * lx
    const oz = z - az - u * lz
    const d = Math.hypot(ox, oz)
    if (d < best.distance) best = { distance: d, dx: ox / d, dz: oz / d }
  }
  return best
}

/**
 * The floe field: a jittered grid over the shelf's flat snow (`ground` at the floor), every floe `trackClear` clear of the
 * track's line so none sits on a trestle. Seeded: the same field every run.
 */
export function layFloes(ground: HeightFunction, track: readonly TrackSample[]): Floe[] {
  const rng = createRng(hashString('shelfBreak'))
  const floes: Floe[] = []
  for (let z = SHELF_BOUNDS.minZ; z <= SHELF_BOUNDS.maxZ; z += SHELF.cell) {
    for (let x = SHELF_BOUNDS.minX; x <= SHELF_BOUNDS.maxX; x += SHELF.cell) {
      const fx = x + (rng() - 0.5) * SHELF.cell * 0.5
      const fz = z + (rng() - 0.5) * SHELF.cell * 0.5
      const r = SHELF.cell * (0.4 + rng() * 0.12)
      const yaw = rng() * Math.PI * 2
      const phase = rng() * Math.PI * 2
      if (ground(fx, fz) > SHELF.floorY + 0.5) continue
      if (track.some((s) => Math.hypot(s.x - fx, s.z - fz) < SHELF.trackClear + r * SHELF.closedScale)) continue
      const { distance, ...away } = fromCrack(fx, fz)
      floes.push({ x: fx, z: fz, r, yaw, phase, ...away, fromCrack: distance })
    }
  }
  return floes
}

/** The Yeti's valley's rails run north along this x, and their arc distance at z = 0 (`shelfBreak.test.ts`). */
export const RAILS_X = 1971
export const RAILS_S = 6588

/** The z each landing's ice cliff starts at (#2512), clear of the rider's line to the stands the Yeti takes before its fall (`YETI_STANDS`). */
export const CLIFFS = [-290, 370, 510] as const
const CLIFF_SLABS = 8
const SLAB_STEP = 26

/** A slab of a cliff. */
export interface Serac {
  x: number
  z: number
  r: number
  height: number
  yaw: number
  /** Which of `CLIFFS` it stands in. */
  fall: number
}

export function laySeracs(): Serac[] {
  const rng = createRng(1)
  return CLIFFS.flatMap((from, fall) => Array.from({ length: CLIFF_SLABS }, (_, i) => ({
    x: RAILS_X + (fall && i % 2 ? 1 : -1) * (140 + rng() * 30),
    z: from + i * SLAB_STEP,
    r: 26 + rng() * 14,
    height: 110 + rng() * 90,
    yaw: rng() * 6,
    fall,
  })))
}

/** Where the last cliff's snowmen land: far enough out to show beside the Yeti aboard on an upright phone, near enough that the ride passes them soon after he falls. The first breaks out in his leap, or he is all there is to shoot (#2858). */
export const CLINGERS = [0, 1, 2, 3].map((i) => ({ x: RAILS_X + (i % 2 ? -128 : 128), z: 585 + i * 28, breakZ: [-20, 107, 149, 191][i] }))
