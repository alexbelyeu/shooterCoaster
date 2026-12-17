/**
 * Repair drones (#1613, level 7, `repairs-others`): a small orange drone shadows a group of billboard bots from over its
 * street. A bot shot down within `reach` of a free drone with a kit left is a job: the drone flies to the wreck, hovers
 * over it mending for `seconds`, and the bot is rebuilt where it fell (`RepairDrone.tsx` joins it back), then the drone
 * flies home. A rebuilt bot is never rebuilt again, and each drone carries `REPAIR.kits` (`levels/scoring.ts`, which
 * counts every kit's bot in `maxScore`). Shot before the rebuild is done, the drone takes the job with it: the bot stays down.
 *
 * Every drone alive joins `CREW` (`joinCrew`) and posts where it is each frame (`postRepairer`); a bot's kill calls
 * `callRepair`, and the drone reads where it is from `repairPose`. Times are game seconds.
 */
import { REPAIR } from '@/levels/scoring'

export const REPAIR_CREW = {
  /** How far (across the ground) a drone answers a downed bot from. */
  reach: 420,
  /** How high over its street spot a drone shadows its group. */
  hover: 90,
  /** How high over a wreck's ground it hovers while it mends: just over a standing bot's bulbs (~57 at its scale of 8). */
  over: 72,
  /** Its flight to a wreck and back, world units per second, and never quicker than `minFly` seconds. */
  speed: 320,
  minFly: 0.5,
  /** Seconds over the wreck before the bot stands again. */
  seconds: 2,
} as const

export const REPAIR_STAGE = { shadow: 0, fly: 1, mend: 2, back: 3 } as const
export type RepairStage = (typeof REPAIR_STAGE)[keyof typeof REPAIR_STAGE]

export interface Repairer {
  /** Where it is (posted each frame) and its spot over the street it shadows from. */
  x: number
  y: number
  z: number
  homeX: number
  homeY: number
  homeZ: number
  posted: boolean
  /** Shot, or gone: it answers nothing more. */
  down: boolean
  /** Climbing out (`DRONE_FLEE`): it answers nothing more, or it would leap back down by the climb when the job ends. */
  leaving: boolean
  kits: number
  /** The job: when it was called (-1: none), where it set off from, and the wreck's ground. */
  calledAt: number
  fromX: number
  fromY: number
  fromZ: number
  wreckX: number
  wreckY: number
  wreckZ: number
  arriveAt: number
  doneAt: number
  backAt: number
  /** The job's bot is rebuilt (`finishRepair` said so once). */
  rebuilt: boolean
}

export function createRepairer(): Repairer {
  // eslint-disable-next-line sc/no-hot-path-alloc -- cold: once per drone, as it mounts
  return {
    x: 0, y: 0, z: 0, homeX: 0, homeY: 0, homeZ: 0, posted: false, down: false, leaving: false, kits: REPAIR.kits,
    calledAt: -1, fromX: 0, fromY: 0, fromZ: 0, wreckX: 0, wreckY: 0, wreckZ: 0, arriveAt: 0, doneAt: 0, backAt: 0, rebuilt: false,
  }
}

/** Every repair drone alive on the level. */
export const CREW: Repairer[] = []

export function joinCrew(r: Repairer): void {
  CREW.push(r)
}

export function leaveCrew(r: Repairer): void {
  const i = CREW.indexOf(r)
  if (i >= 0) CREW.splice(i, 1)
}

export function postRepairer(r: Repairer, x: number, y: number, z: number): void {
  r.x = x
  r.y = y
  r.z = z
  r.posted = true
}

/** On a job (flying to it, mending, or flying home) at `time`. */
export function busy(r: Repairer, time: number): boolean {
  return r.calledAt >= 0 && time < r.backAt
}

function flySeconds(dx: number, dy: number, dz: number): number {
  return Math.max(REPAIR_CREW.minFly, Math.hypot(dx, dy, dz) / REPAIR_CREW.speed)
}

/**
 * A bot shot down on the ground at (`x`, `y`, `z`): the nearest free drone of `crew` within `reach` with a kit left
 * takes the job, spending the kit. Never call it for a rebuilt bot. Returns the drone, or null when none answers.
 */
export function callRepair(x: number, y: number, z: number, time: number, crew: readonly Repairer[] = CREW): Repairer | null {
  let best: Repairer | null = null
  let bestD: number = REPAIR_CREW.reach
  for (const r of crew) {
    if (r.down || r.leaving || !r.posted || r.kits <= 0 || busy(r, time)) continue
    const d = Math.hypot(r.x - x, r.z - z)
    if (d <= bestD) {
      best = r
      bestD = d
    }
  }
  if (!best) return null
  const overY = y + REPAIR_CREW.over
  best.kits--
  best.calledAt = time
  best.fromX = best.x
  best.fromY = best.y
  best.fromZ = best.z
  best.wreckX = x
  best.wreckY = y
  best.wreckZ = z
  best.arriveAt = time + flySeconds(x - best.x, overY - best.y, z - best.z)
  best.doneAt = best.arriveAt + REPAIR_CREW.seconds
  best.backAt = best.doneAt + flySeconds(best.homeX - x, best.homeY - overY, best.homeZ - z)
  best.rebuilt = false
  return best
}

/** True once, on the first call at or past the job's end of mending: the bot stands again. */
export function finishRepair(r: Repairer, time: number): boolean {
  if (r.calledAt < 0 || r.rebuilt || r.down || time < r.doneAt) return false
  r.rebuilt = true
  return true
}

/** The drone shot (or gone): it answers nothing more, and a job not yet done is dropped. True when one was (the spark burst). */
export function scrapRepair(r: Repairer, time: number): boolean {
  const dropped = r.calledAt >= 0 && !r.rebuilt && time < r.doneAt
  r.down = true
  if (dropped) r.calledAt = -1
  return dropped
}

const smooth = (u: number) => u * u * (3 - 2 * u)

function lerpTo(out: { x: number; y: number; z: number }, ax: number, ay: number, az: number, bx: number, by: number, bz: number, u: number) {
  const s = smooth(Math.min(1, Math.max(0, u)))
  out.x = ax + (bx - ax) * s
  out.y = ay + (by - ay) * s
  out.z = az + (bz - az) * s
}

/**
 * Where the drone is at `time`, into `out`, and its stage: over its spot shadowing; flying out to the wreck; over it
 * mending; flying home. Bob and tilt are the component's.
 */
export function repairPose(r: Repairer, time: number, out: { x: number; y: number; z: number }): RepairStage {
  if (!busy(r, time) || time < r.calledAt) {
    out.x = r.homeX
    out.y = r.homeY
    out.z = r.homeZ
    return REPAIR_STAGE.shadow
  }
  const overY = r.wreckY + REPAIR_CREW.over
  if (time < r.arriveAt) {
    lerpTo(out, r.fromX, r.fromY, r.fromZ, r.wreckX, overY, r.wreckZ, (time - r.calledAt) / (r.arriveAt - r.calledAt))
    return REPAIR_STAGE.fly
  }
  if (time < r.doneAt) {
    out.x = r.wreckX
    out.y = overY
    out.z = r.wreckZ
    return REPAIR_STAGE.mend
  }
  lerpTo(out, r.wreckX, overY, r.wreckZ, r.homeX, r.homeY, r.homeZ, (time - r.doneAt) / (r.backAt - r.doneAt))
  return REPAIR_STAGE.back
}

/** When a rebuilt bot's sign flickers on and off as it powers up, seconds after it stands: lit for good past the last. */
export const REBUILT_FLICKER = [0.1, 0.16, 0.3, 0.38, 0.46] as const

/** Whether a rebuilt bot shows `age` seconds after it stands: dark at first, then flickering on. */
export function rebuiltShows(age: number): boolean {
  let toggles = 0
  for (const t of REBUILT_FLICKER) if (age >= t) toggles++
  return toggles % 2 === 1
}
