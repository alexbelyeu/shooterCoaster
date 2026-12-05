/**
 * Bat roosts (#1610, level 10's `roost` waves, `startles-roost`): a roost's bats hang folded under the caps of the drift's
 * timber sets ahead of the car, one to a cap, either side in turn (two to a cap bunch in one aim circle seen down the drift). A shot whose line passes within `ROOST.startle` of a sleeper (a miss, or a
 * shot at anything else nearby) wakes the roost: its bats drop, unfold and swarm at the car, nearest the shot first. A
 * shot aimed at a sleeper wakes nobody, and its kill pays `QUIET`. The shot rule and the swarm's path are
 * `batRoost.hot.ts`; this half makes a roost and hangs its bats. Pure: no React, three.js or DOM.
 */
import type { ArcTable } from '@/track/arcLength'
import type { Vec3 } from '@/utils/vec3'

export const ROOST = {
  /** A shot line this close (world units) to a sleeper wakes the roost. */
  startle: 170,
  /** A sleeper killed this recently (game seconds) still counts as the shot's target: its kill may land before the shot is judged. */
  recent: 0.3,
  /** Between one bat waking and the next, nearest the shot first. */
  wakeGap: 0.14,
  /** The drop off the cap as the wings unfold, and how far it falls. */
  unfold: 0.4,
  drop: 24,
  /** The swarm at the car: seconds from the drop to past the car, how far behind it, its swirl's radius and sweep (radians). */
  swarmSeconds: 2.8,
  pass: 90,
  swirl: 75,
  spin: 2.5 * Math.PI,
  /** A roost hangs from the first set at least this far (arc units) ahead of the rider when its wave comes. */
  ahead: 450,
  /** Its bats' size (`EnemyProps.scale`): one folded fits under a cap with the car passing beneath. */
  scale: 0.55,
  /** The bat's feet over its origin, in model units at a size of 1 (`Bat.tsx` draws it at 8). */
  feet: 1.9 * 8,
} as const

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
  create: (count: number, serial: number) => Roost
  /** Each bat's spot for a wave of `count` (`placeRoost`). */
  place: (table: ArcTable, riderIndex: number, count: number) => Vec3[]
}

/** `plan` with the roost's behaviour attached. */
export function roostSpec(plan: RoostPlan): RoostSpec {
  return {
    ...plan,
    scale: ROOST.scale,
    create: createRoost,
    place: (table, riderIndex, count) => placeRoost(plan, plan.sets(table), table, riderIndex, count),
  }
}

export interface RoostBat {
  /** Where it is, posted each frame. */
  x: number
  y: number
  z: number
  /** Game time it was shot, -1 alive. */
  diedAt: number
  /** Game time it starts to wake, -1 asleep. */
  wakeAt: number
  /** Scratch: its distance from the shot line being judged. */
  miss: number
  /** Its swarm path's start in the camera's frame (right, up, forward), set as it starts; and where it ended, behind the car. */
  swarming: boolean
  r0: number
  u0: number
  f0: number
  ended: boolean
  ex: number
  ey: number
  ez: number
  /** Its place round the swirl (radians). */
  phase: number
}

export interface Roost {
  bats: RoostBat[]
  /** The last shot judged (`lastShot.serial`). */
  serial: number
}

/** A roost of `count` bats, fresh for each run; `serial` is the shot already fired when it hangs. */
export function createRoost(count: number, serial: number): Roost {
  return {
    serial,
    bats: Array.from({ length: count }, (_, i) => ({
      x: 0, y: 0, z: 0, diedAt: -1, wakeAt: -1, miss: 0,
      swarming: false, r0: 0, u0: 0, f0: 0, ended: false, ex: 0, ey: 0, ez: 0,
      phase: (i / count) * Math.PI * 2,
    })),
  }
}

/** Still asleep at `time`: not woken yet (or not yet its turn) and not shot. */
export function asleep(bat: RoostBat, time: number): boolean {
  return bat.diedAt < 0 && (bat.wakeAt < 0 || time < bat.wakeAt)
}

/**
 * Each bat's spot, one to a cap from the first set `ROOST.ahead` past the rider (the last sets if the roost runs out of
 * them): under the cap either side of the rails, its origin `feet` below it at the roost's size, hanging straight down.
 */
export function placeRoost(spec: RoostPlan, sets: readonly number[], table: ArcTable, riderIndex: number, count: number): Vec3[] {
  const from = table.s[riderIndex] + ROOST.ahead
  let first = sets.findIndex((i) => table.s[i] >= from)
  const caps = count
  if (first < 0 || first + caps > sets.length) first = Math.max(0, sets.length - caps)
  return Array.from({ length: count }, (_, k) => {
    const i = sets[Math.min(sets.length - 1, first + k)]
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
