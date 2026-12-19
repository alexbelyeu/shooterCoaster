import { ROOST, createRoost, type Roost } from '@/entities/enemies/batRoost'
import type { ArcTable } from '@/track/arcLength'
import type { Vec3 } from '@/utils/vec3'

/**
 * Where a `roost` wave hangs (#1610, level 10's bat roosts): one bat to a cap of the drift's timber sets ahead of the car,
 * either side in turn, never on a cap another roost of the run already holds (#1636). Its behaviour once hung is
 * `entities/enemies/batRoost.ts`. Pure: no React, three.js or DOM.
 */

/** Where a roost hangs: the drift's timber sets (`BiomeDefinition.roost`). */
export interface RoostPlan {
  /** The arc samples of the sets a roost may hang from, along the track. */
  sets: (table: ArcTable) => readonly number[]
  /** The cap's underside over the rails, and how far either side of the centreline a bat hangs from it. */
  under: number
  side: number
}

/**
 * A roost plan with its behaviour: the spawner (shared by every level) only calls these, so the roost's code ships
 * in the world chunk that builds the spec (`roostSpec`), not in the shared JS.
 */
export interface RoostSpec extends RoostPlan {
  /** The bats' size (`ROOST.scale`). */
  scale: number
  create: (count: number) => Roost
  /** Hangs `roost` ahead of the rider, off the caps `others` hold, and judges shots from `serial` on (`hangRoost`). */
  hang: (roost: Roost, table: ArcTable, riderIndex: number, others: Iterable<Roost>, serial: number) => Vec3[]
}

/** `plan` with the roost's behaviour attached. */
export function roostSpec(plan: RoostPlan): RoostSpec {
  return {
    ...plan,
    scale: ROOST.scale,
    create: createRoost,
    hang: (roost, table, riderIndex, others, serial) => hangRoost(plan, roost, table, riderIndex, others, serial),
  }
}

/**
 * The caps (arc samples) a roost of `count` hangs from: the first `count` of `sets` at least `ROOST.ahead` past the rider
 * and not in `taken`, else the last `count` free ones. Only when fewer than `count` are free does it share a cap.
 */
export function roostCaps(sets: readonly number[], table: ArcTable, riderIndex: number, count: number, taken: ReadonlySet<number>): number[] {
  const free = sets.filter((i) => !taken.has(i))
  const from = table.s[riderIndex] + ROOST.ahead
  const pool = free.length >= count ? free : sets
  let first = pool.findIndex((i) => table.s[i] >= from)
  if (first < 0 || first + count > pool.length) first = Math.max(0, pool.length - count)
  return Array.from({ length: count }, (_, k) => pool[Math.min(pool.length - 1, first + k)])
}

/** Each bat's spot under `caps`: either side of the rails in turn, its origin `feet` below the cap at the roost's size. */
export function placeRoost(spec: RoostPlan, caps: readonly number[], table: ArcTable): Vec3[] {
  return caps.map((i, k) => {
    const a = Math.max(0, i - 2)
    const b = Math.min(table.count - 1, i + 2)
    const fx = table.x[b] - table.x[a]
    const fz = table.z[b] - table.z[a]
    const l = Math.hypot(fx, fz) || 1
    const side = (k % 2 === 0 ? 1 : -1) * spec.side
    return {
      x: table.x[i] - (fz / l) * side,
      y: table.y[i] + spec.under - ROOST.feet * ROOST.scale,
      z: table.z[i] + (fx / l) * side,
    }
  })
}

/**
 * Hangs `roost` as its wave comes: takes its caps (`roostCaps`, off those `others` hold) and the shot already fired
 * (`serial`), so no earlier shot is judged against it. Returns each bat's spot.
 */
export function hangRoost(plan: RoostPlan, roost: Roost, table: ArcTable, riderIndex: number, others: Iterable<Roost>, serial: number): Vec3[] {
  const taken = new Set<number>()
  for (const other of others) if (other !== roost) for (const i of other.caps) taken.add(i)
  roost.caps = roostCaps(plan.sets(table), table, riderIndex, roost.bats.length, taken)
  roost.serial = serial
  return placeRoost(plan, roost.caps, table)
}
