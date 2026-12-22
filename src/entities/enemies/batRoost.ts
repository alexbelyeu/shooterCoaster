/**
 * Bat roosts (#1610, level 10's `roost` waves, `startles-roost`): a roost's bats hang folded under the caps of the drift's
 * timber sets ahead of the car, one to a cap, either side in turn (two to a cap bunch in one aim circle seen down the drift). A shot whose line passes within `ROOST.startle` of a sleeper (a miss, or a
 * shot at anything else nearby) wakes the roost: its bats drop, unfold and swarm at the car, nearest the shot first. A
 * shot aimed at a sleeper wakes nobody, and its kill pays `QUIET`. The shot rule and the swarm's path are
 * `batRoost.hot.ts`; this half makes a roost; `entities/spawning/roost.ts` hangs it. Pure: no React, three.js or DOM.
 */

/** `Bat.tsx` draws its model at this size, before an `EnemyProps.scale`. */
export const BAT_MODEL_SCALE = 12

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
  scale: 0.367,
  /** Its bats are hit this much wider than that (`EnemyProps.radiusScale`), so a small sleeper is no harder to hit. */
  hit: 1.5,
  /** The bat's feet over its origin at a size of 1. */
  feet: 1.9 * BAT_MODEL_SCALE,
} as const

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
  /** The last shot judged (`lastShot.serial`): the shot already fired when it hangs (`hangRoost`). */
  serial: number
  /** The caps (arc samples) its bats hang from, empty until it hangs: another roost keeps off them. */
  caps: number[]
}

/** A roost of `count` bats, fresh for each run, not yet hung. */
export function createRoost(count: number): Roost {
  return {
    serial: 0,
    caps: [],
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
