import { sub, type Vec3 } from '@/utils/vec3'
import type { HeightFunction } from '@/utils/terrainNoise'
import { WATER_Y, type Surface } from './enemyPlacement'

export const NEAR_FIELD = 40
export const AIR_CLEARANCE = 60
const GROUND_OFFSET = 5
export const WATER_SEARCH_STEP = 150
export const WATER_SEARCH_TRIES = 12

/** An interior's walls and roof, already inset: every placement stays inside (the gym's hall, `BiomeDefinition.bounds`). */
export interface PlacementBounds {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  maxY: number
  /** An interior whose rock isn't a box (the mine's cave, #1268): the box clamp first, then this keeps a point inside it. */
  shell?: PlacementShell
}

/** A rock shell placements stay inside, already inset (`caveShell.ts` `CAVE_PLACEMENT`). Neither call allocates. */
export interface PlacementShell {
  inside(x: number, y: number, z: number): boolean
  /** Moves `p` in place to the nearest inside point toward the shell's axis (lower, if it is over the roof there). */
  pullIn(p: Vec3): void
}

/** A circle (XZ) a ground enemy stood away from the track keeps out of: a landmark or a big prop (`BiomeDefinition.keepOff`). */
export interface KeepOff {
  x: number
  z: number
  r: number
}

/** Whether `p` is `margin` or more outside every `keepOff` circle. */
export function clearOfKeepOff(p: Vec3, keepOff: readonly KeepOff[], margin: number): boolean {
  return keepOff.every((c) => Math.hypot(p.x - c.x, p.z - c.z) >= c.r + margin)
}

export function insideBounds(p: Vec3, b: PlacementBounds): boolean {
  return p.x >= b.minX && p.x <= b.maxX && p.z >= b.minZ && p.z <= b.maxZ && p.y <= b.maxY && (!b.shell || b.shell.inside(p.x, p.y, p.z))
}

/** `p` moved to the nearest point inside `b`, or `p` itself with no bounds. */
export function clampToBounds(p: Vec3, b: PlacementBounds | undefined): Vec3 {
  return b ? clampIntoBounds({ x: p.x, y: p.y, z: p.z }, b) : p
}

/** `clampToBounds` in place, for per-frame callers (the intro camera). */
export function clampIntoBounds<T extends Vec3>(p: T, b: PlacementBounds | undefined): T {
  if (!b) return p
  p.x = Math.min(b.maxX, Math.max(b.minX, p.x))
  p.y = Math.min(p.y, b.maxY)
  p.z = Math.min(b.maxZ, Math.max(b.minZ, p.z))
  b.shell?.pullIn(p)
  return p
}

export function settle(p: Vec3, surface: Surface, groundFn: HeightFunction): Vec3 {
  const ground = groundFn(p.x, p.z)
  if (surface === 'ground') return { x: p.x, y: ground + GROUND_OFFSET, z: p.z }
  if (surface === 'water') return { x: p.x, y: Math.max(WATER_Y, ground + GROUND_OFFSET), z: p.z }
  return { x: p.x, y: Math.max(p.y, ground + AIR_CLEARANCE), z: p.z }
}

/**
 * A biome's move of a spot `p` out of its buildings: a ground enemy onto open ground (#963), an air enemy into open air
 * (#871). `eyesSeeing` gives, for a candidate spot, the eyes of the approach's looks that have it in their cone, so the
 * biome can pick the one its own buildings hide least; without it (a scatter wave has no approach) the nearest clear spot.
 */
export interface SpotClearer {
  /** `taken`: where the wave's others stand already; a `crew` spot goes by the ones of them the rider sees. */
  (p: Vec3, eyesSeeing?: (q: Vec3) => Vec3[], taken?: readonly Vec3[], crew?: boolean): Vec3
  /** Whether the biome's buildings stand between `eye` and `p`: a narrow screen's wave is laid out by what they leave in sight (#2508). */
  hides?: (eye: Vec3, p: Vec3) => boolean
}

/** `p` pushed straight away from the camera to at least `min`. */
export function outsideNearField(p: Vec3, camera: Vec3, min = NEAR_FIELD): Vec3 {
  const d = sub(p, camera)
  const len = Math.hypot(d.x, d.y, d.z)
  if (len >= min) return p
  if (len < 1e-6) return { x: p.x, y: p.y + min, z: p.z }
  const k = min / len
  return { x: camera.x + d.x * k, y: camera.y + d.y * k, z: camera.z + d.z * k }
}
