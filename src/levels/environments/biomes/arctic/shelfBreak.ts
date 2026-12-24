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
import { alongSegment, BIOME_TERRAIN_CONFIGS, type HeightFunction, type NoiseTerrainConfig, type TrackSample } from '@/utils/terrainNoise'

/**
 * The airtime crest's second, where the shelf breaks: the ride (`arcticTrack.ts`) lands its crest on it. It lives here, not
 * there, so the world chunk doesn't pull in the ride builder (#1807).
 */
export const CREST_SECOND = 27

/** The shelf: the ravines' floors. */
export const SHELF_RAVINES = (BIOME_TERRAIN_CONFIGS.arctic as NoiseTerrainConfig).ravines!

const FLOOR_Y = SHELF_RAVINES[0].y

export const SHELF = {
  /** The shelf's snow, and the sea over it once it breaks: high enough over the snow never to fight it for depth. */
  floorY: FLOOR_Y,
  waterY: FLOOR_Y + 4,
  /** A floe's height (half under the sea's surface) and the spacing of their grid. */
  floeThickness: 3,
  /** Before the sea reaches it a floe sits this far under where it floats (its top 2 over the snow, clear of it for depth), and floats up as it comes in. */
  floeRise: 3.5,
  /** How deep under the sea's surface what stands on the broken shelf stands (`STAND_Y`). */
  wade: 1,
  cell: 38,
  /** Floes keep this far (horizontally) from the track, clear of its trestles. */
  trackClear: 30,
  /** The crack starts at the crest and runs the shelf's length in `crackS`. */
  crackAt: CREST_SECOND,
  crackS: 1.2,
  /** The sea opens out from the crack (to `revealReach` units from it) and the floes drift apart over `splitS` from `splitAt`. */
  splitAt: CREST_SECOND + 0.7,
  splitS: 1.8,
  revealReach: 420,
  /** A floe starts this much bigger (the shelf still whole: no gap between them) and drifts `spread` units from the crack. */
  closedScale: 1.35,
  spread: 9,
} as const

/** The crack's line across the shelf, west of the track: the basin under the helix, then north up the valley. */
export const CRACK_PATH = [
  [1640, -1010],
  [1830, -760],
  [1880, 600],
] as const

export const CRACK_LENGTH = [0, 1].reduce((l, i) => l + Math.hypot(CRACK_PATH[i + 1][0] - CRACK_PATH[i][0], CRACK_PATH[i + 1][1] - CRACK_PATH[i][1]), 0)

/** The shelf's bounds: every ravine's floor and walls (where the sea is drawn). */
export const SHELF_BOUNDS = SHELF_RAVINES.reduce(
  (b, r) => {
    const reach = r.halfWidth + r.wall
    return {
      minX: Math.min(b.minX, r.ax - reach, r.bx - reach),
      maxX: Math.max(b.maxX, r.ax + reach, r.bx + reach),
      minZ: Math.min(b.minZ, r.az - reach, r.bz - reach),
      maxZ: Math.max(b.maxZ, r.az + reach, r.bz + reach),
    }
  },
  { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity },
)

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
    if (d < best.distance) best = { distance: d, dx: d > 1e-6 ? ox / d : -lz / Math.hypot(lx, lz), dz: d > 1e-6 ? oz / d : lx / Math.hypot(lx, lz) }
  }
  return best
}

/**
 * The floe field: a jittered grid over the shelf's flat snow (`ground` at the floor), every floe `trackClear` clear of the
 * track's line so none sits on a trestle. Seeded: the same field every run.
 */
export function layFloes(ground: HeightFunction, track: readonly TrackSample[]): Floe[] {
  const rng = createRng(hashString('shelfBreak'))
  const { cell, trackClear, floorY } = SHELF
  const floes: Floe[] = []
  for (let z = SHELF_BOUNDS.minZ; z <= SHELF_BOUNDS.maxZ; z += cell) {
    for (let x = SHELF_BOUNDS.minX; x <= SHELF_BOUNDS.maxX; x += cell) {
      const fx = x + (rng() - 0.5) * cell * 0.5
      const fz = z + (rng() - 0.5) * cell * 0.5
      const r = cell * (0.4 + rng() * 0.12)
      const yaw = rng() * Math.PI * 2
      const phase = rng() * Math.PI * 2
      if (ground(fx, fz) > floorY + 0.5) continue
      if (track.some((s) => Math.hypot(s.x - fx, s.z - fz) < trackClear + r * SHELF.closedScale)) continue
      const crack = fromCrack(fx, fz)
      floes.push({ x: fx, z: fz, r, yaw, phase, dx: crack.dx, dz: crack.dz, fromCrack: crack.distance })
    }
  }
  return floes
}

/** The Yeti's valley's rails run north along this x, and their arc distance at z = 0 (`shelfBreak.test.ts`). */
export const RAILS_X = 1971
export const RAILS_S = 6568

/**
 * The ice cliffs each of the Yeti's landings brings down (#2512), by the z they start at. Each stands clear of the rider's
 * line to the stands he takes before its fall (`YETI_STANDS`): the first on the right wall alone, the others past his first two.
 */
export const CLIFFS = [-290, 370, 510] as const
/** Slabs to a cliff, and the units between them. */
const CLIFF_SLABS = 8
const SLAB_STEP = 26

/** A slab of a cliff, standing in the sea till its fall. */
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

/**
 * Where the snowmen on the last cliff come down (`arcticBreakOut`): each breaks out as the rider passes `breakZ` and lands
 * on the water ahead, far enough out to show beside the Yeti aboard on an upright phone, near enough that the ride has
 * passed them all soon after he falls.
 */
export const CLINGERS = [0, 1, 2, 3].map((i) => ({ x: RAILS_X + (i % 2 ? -128 : 128), z: 585 + i * 28, breakZ: 65 + i * 42 }))
