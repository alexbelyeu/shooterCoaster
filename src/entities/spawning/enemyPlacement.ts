import type { EnemyType, EnemyWave, WallSurface } from '@/types/level'
import type { ArcTable } from '@/track/arcLength'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { Rng } from '@/utils/rng'
import { maxReadableDistance } from '../enemies/enemyReadability'
import { CLIMB } from '../enemies/climbMotion'
import { HOP } from '../enemies/hopGlideMotion'
import { CRAWL } from '../enemies/templeSpiderMotion'

export const WATER_Y = 0
/** Ground below this is sea deep enough to spawn in. */
export const WATER_DEPTH = -5

export type Surface = 'air' | 'ground' | 'water' | 'wall'

/** Uniform over a disc around the origin; `y` is above the terrain, or above `WATER_Y` on water. */
export interface ScatterBand {
  radiusMin: number
  radiusSpan: number
  yMin: number
  ySpan: number
}

export interface EnemyPlacementRule {
  surface: Surface
  /**
   * `'trackside'`: beside the track ahead of the rider (`placeTracksideWave`, #179). `'wall'`: at the foot of one of the
   * level's walls (`wallSlots`), which it climbs (#453). `'swarm'`: clustered on one wall the rider will see when the wave
   * activates (`swarmSlots`, `placeWallSwarm`, #516).
   * `'wall'` keeps the climber's `CLIMB.margin` and `WALL_STANDOFF`; a `'swarm'` member keeps its own `fit`.
   */
  scatter: ScatterBand | 'trackside' | 'wall' | 'swarm'
  /** A swarm member's spots: this far inside its wall's edges, its origin `standoff` off the face (#1195). */
  fit?: { margin: number; standoff: number }
  /** How far from its placed spot the enemy wanders: a trackside spot keeps this much further out of `keepOff` (#708). */
  roam?: number
  /** Can travel under the sand to its trackside slot first (#1361, `EnemyWave.wakes`, `sandWake.ts`): only the scorpion draws one. */
  wakes?: boolean
}

/**
 * Whether a wave's `wakes` can come in under the sand: only a type that draws a wake (`wakes`), placed trackside as a
 * scatter (not a dark floor, perch, dune slip or formation, which the spawner places first). `maxScore` counts every wake's bonus, so
 * a level that asks for one elsewhere fails `LevelRegistry.test.ts`.
 */
export function wakesAllowed(wave: EnemyWave): boolean {
  if (!wave.wakes) return true
  const rule = ENEMY_PLACEMENT[wave.type]
  return !!rule.wakes && rule.scatter === 'trackside' && !wave.darkFloor && !wave.perch && !wave.slip && (!wave.formation || wave.formation === 'scatter')
}

/** The radius of the loop a scorpion scuttles round, through its spawn (`Scorpion.tsx`): it wanders up to twice this away. */
export const SCUTTLE_RADIUS = 20

const band = (radiusMin: number, radiusSpan: number, yMin: number, ySpan = 0): ScatterBand => ({ radiusMin, radiusSpan, yMin, ySpan })

/** The one table of per-enemy placement rules. */
export const ENEMY_PLACEMENT: Record<EnemyType, EnemyPlacementRule> = {
  // Over the park, a little beyond the track (~±1100), so they float close to the ride (#20).
  balloon: { surface: 'air', scatter: band(0, 1700, 40, 160) },
  balloonAnimal: { surface: 'air', scatter: band(0, 1700, 40, 160) },
  crow: { surface: 'air', scatter: band(100, 1200, 100, 160) },
  toucan: { surface: 'air', scatter: band(100, 1200, 100, 160) },
  snapjaw: { surface: 'ground', scatter: 'trackside' },
  skua: { surface: 'air', scatter: band(100, 1200, 100, 160) },
  scorpion: { surface: 'ground', scatter: 'trackside', roam: 2 * SCUTTLE_RADIUS, wakes: true },
  shark: { surface: 'water', scatter: 'trackside' },
  jellyfish: { surface: 'water', scatter: 'trackside' },
  flyingFish: { surface: 'water', scatter: band(100, 1000, 0) },
  snowman: { surface: 'ground', scatter: 'trackside' },
  snowmanScout: { surface: 'ground', scatter: 'trackside' },
  snowmanBrute: { surface: 'ground', scatter: 'trackside' },
  emberWisp: { surface: 'air', scatter: band(200, 2800, 60, 140) },
  lavaGolem: { surface: 'ground', scatter: 'trackside' },
  fireImp: { surface: 'ground', scatter: 'trackside' },
  infernalDrake: { surface: 'air', scatter: band(300, 2600, 150, 100) },
  climber: { surface: 'wall', scatter: 'wall' },
  rat: { surface: 'ground', scatter: 'trackside' },
  dustBunny: { surface: 'ground', scatter: 'trackside' },
  lanternfly: { surface: 'wall', scatter: 'swarm', fit: HOP },
  templeSpider: { surface: 'wall', scatter: 'swarm', fit: CRAWL },
  // Hovers in the street canyons ahead of the rider, about the ride's height
  hoverDrone: { surface: 'air', scatter: band(150, 1400, 50, 150) },
  // On the pavement beside the track (`BiomeDefinition.clearGround`), marching up and down its street
  billboardBot: { surface: 'ground', scatter: 'trackside', roam: 16 },
  // Over a pavement spot among its bots (`REPAIR_CREW.hover` up), flying out to a wreck and back (`botRepair.hot.ts`)
  repairDrone: { surface: 'ground', scatter: 'trackside' },
  // Over the cloud sea (level 9's floor, far under the ride), at the ride's height
  kiteRaider: { surface: 'air', scatter: band(200, 1800, 300, 280) },
  bat: { surface: 'air', scatter: band(100, 1500, 90, 220) },
  ghostLantern: { surface: 'air', scatter: band(150, 1400, 80, 200) },
  // Beside the track; its cart then rolls on level 10's side rail (`SkeletonMiner.tsx`), wherever this puts it
  skeletonMiner: { surface: 'ground', scatter: 'trackside' },
  // Drifting between the islands at the ride's height, a little lower than the kites
  stormPuff: { surface: 'air', scatter: band(200, 1800, 260, 220) },
  skyManta: { surface: 'air', scatter: band(200, 1800, 60, 120) },
}

export const GOLDEN_BALLOON_SCATTER = band(0, 3000, 50, 100)

const WATER_SPAWN_ATTEMPTS = 20

/** On water, re-rolled until it is over the sea. */
export function scatterSpawn(b: ScatterBand, surface: Surface, heightFn: HeightFunction, rng: Rng) {
  let x: number
  let z: number
  let attempts = 0
  do {
    const r = Math.sqrt(rng()) * b.radiusSpan + b.radiusMin
    const theta = rng() * 2 * Math.PI
    x = Math.cos(theta) * r
    z = Math.sin(theta) * r
    attempts++
  } while (surface === 'water' && heightFn(x, z) > WATER_DEPTH && attempts < WATER_SPAWN_ATTEMPTS)
  const base = surface === 'water' ? WATER_Y : heightFn(x, z)
  const y = base + b.yMin + (b.ySpan !== 0 ? rng() * b.ySpan : 0)
  return { x, y, z }
}

const READABLE_SPAWN_ATTEMPTS = 30
/** ~256 points around the track. */
const TRACK_DIST_STRIDE = 32

function trackDistSq(p: { x: number; y: number; z: number }, table: ArcTable): number {
  let best = Infinity
  for (let i = 0; i < table.count; i += TRACK_DIST_STRIDE) {
    const dx = table.x[i] - p.x
    const dy = table.y[i] - p.y
    const dz = table.z[i] - p.z
    const d = dx * dx + dy * dy + dz * dz
    if (d < best) best = d
  }
  return best
}

/** A scatter spawn re-rolled until it is within `maxReadableDistance` of the track (#15), else the closest try. */
export function readableScatterSpawn(
  type: EnemyType | 'goldenBalloon',
  b: ScatterBand,
  surface: Surface,
  table: ArcTable,
  heightFn: HeightFunction,
  rng: Rng,
) {
  const maxSq = maxReadableDistance(type) ** 2
  let best = scatterSpawn(b, surface, heightFn, rng)
  let bestSq = trackDistSq(best, table)
  for (let i = 1; i < READABLE_SPAWN_ATTEMPTS && bestSq > maxSq; i++) {
    const p = scatterSpawn(b, surface, heightFn, rng)
    const d = trackDistSq(p, table)
    if (d < bestSq) {
      best = p
      bestSq = d
    }
  }
  return best
}

/** A wall enemy's start: on `wall`, `u` across and `v` up from its bottom-left corner; `seed` picks its route. */
export interface WallSlot {
  wall: WallSurface
  u: number
  v: number
  seed: number
  /** Seconds after its wave arrives that it does (a swarm's later groups, #928); none, with the wave. */
  after?: number
}

/** A wall enemy's origin off the wall's face, world units: its hands and feet on the wall. */
export const WALL_STANDOFF = 11
/** Starts within this fraction of the wall's height from its foot, so a wave doesn't climb in lockstep. */
export const WALL_START_SPREAD = 0.12

/** The walls a climber may go up: every one but the perches (#948). */
export function climbableWalls(walls: readonly WallSurface[]): readonly WallSurface[] {
  return walls.filter((w) => !w.perch)
}

/** Throws unless the ride has walls: the one check every wall wave makes, so its message ships once. */
export function needWalls<T>(walls: readonly T[]): readonly T[] {
  if (walls.length === 0) throw new Error("wall enemies need the ride's walls (LevelRide.walls)")
  return walls
}

export function wallSlots(count: number, walls: readonly WallSurface[], rng: Rng): WallSlot[] {
  const climbable = needWalls(climbableWalls(walls))
  return Array.from({ length: count }, () => {
    const wall = climbable[Math.floor(rng() * climbable.length)]
    const margin = Math.min(CLIMB.margin, wall.width / 2)
    return {
      wall,
      u: margin + rng() * (wall.width - 2 * margin),
      v: rng() * WALL_START_SPREAD * wall.height,
      seed: Math.floor(rng() * 0x7fffffff),
    }
  })
}

/** Bystander climbers (#518) stand side by side this far apart along their wall, nudged up to a quarter of it either way. */
export const BYSTANDER_SPACING = 90

/**
 * Bystander climbers' slots, placed on a wall when their wave activates (`spawnPlacement.ts` `placeWallClimbers`):
 * `du` the nudge off its place in the row, `dv` its start as a fraction of the wall's height.
 */
export function bystanderSlots(count: number, rng: Rng): SwarmSlot[] {
  return Array.from({ length: count }, () => ({
    du: (rng() - 0.5) * 0.5 * BYSTANDER_SPACING,
    dv: rng() * WALL_START_SPREAD,
    seed: Math.floor(rng() * 0x7fffffff),
  }))
}

/** A swarm member's place off its swarm's centre on the wall (`u` across, `v` up); `seed` picks its hops. */
export interface SwarmSlot {
  du: number
  dv: number
  seed: number
}

/** A swarm spreads over a disc of this radius × √count on its wall, times `spread` (a wave's `formationSpread`, #1059). */
export const SWARM_SPACING = 34

export function swarmSlots(count: number, rng: Rng, spread = 1): SwarmSlot[] {
  const radius = SWARM_SPACING * Math.sqrt(count) * spread
  return Array.from({ length: count }, () => {
    const r = radius * Math.sqrt(rng())
    const a = rng() * Math.PI * 2
    return { du: r * Math.cos(a), dv: r * Math.sin(a), seed: Math.floor(rng() * 0x7fffffff) }
  })
}

type XYZ = { x: number; y: number; z: number }

/** Off a level (the turntable): a wall of its own facing +z, `standoff` behind `p`, with `p` at its foot. */
export function freeWallSlot(p: XYZ, standoff: number): WallSlot {
  const width = 200
  const wall: WallSurface = {
    id: 'free',
    origin: { x: p.x - width / 2, y: p.y, z: p.z - standoff },
    right: { x: 1, y: 0, z: 0 },
    up: { x: 0, y: 1, z: 0 },
    width,
    height: 10_000,
  }
  return { wall, u: width / 2, v: 0, seed: 0 }
}

/** The wall's face direction, `right × up`, into `out`. */
export function wallNormal(wall: WallSurface, out: XYZ = { x: 0, y: 0, z: 0 }): XYZ {
  const { right: r, up: u } = wall
  out.x = r.y * u.z - r.z * u.y
  out.y = r.z * u.x - r.x * u.z
  out.z = r.x * u.y - r.y * u.x
  return out
}

/** The world point `u` across, `v` up and `off` out from the face of `wall`, into `target`. */
export function wallPoint(wall: WallSurface, u: number, v: number, off: number, target: XYZ, normal: XYZ = wallNormal(wall)): XYZ {
  const { origin: o, right: r, up: w } = wall
  target.x = o.x + r.x * u + w.x * v + normal.x * off
  target.y = o.y + r.y * u + w.y * v + normal.y * off
  target.z = o.z + r.z * u + w.z * v + normal.z * off
  return target
}
