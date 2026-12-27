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
import { copyPoint, type Point3 } from '@/entities/bosses/bossProjectile.hot'
import { REPAIR } from '@/levels/scoring'
import { smoothstep } from '@/utils/ease'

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

/** Its point is where it is, posted each frame. */
export interface Repairer extends Point3 {
  /** Its spot over the street it shadows from. */
  home: Point3
  posted: boolean
  /** Shot, or gone: it answers nothing more. */
  down: boolean
  /** Climbing out (`DRONE_FLEE`): it answers nothing more, or it would leap back down by the climb when the job ends. */
  leaving: boolean
  kits: number
  /** The job: when it was called (-1: none), where it set off from, the wreck's ground, and the point over it where it mends. */
  calledAt: number
  from: Point3
  wreck: Point3
  over: Point3
  arriveAt: number
  doneAt: number
  backAt: number
  /** The job's bot is rebuilt (`finishRepair` said so once). */
  rebuilt: boolean
}

// eslint-disable-next-line sc/no-hot-path-alloc -- cold: as a drone mounts
const point = (): Point3 => ({ x: 0, y: 0, z: 0 })

export function createRepairer(): Repairer {
  // eslint-disable-next-line sc/no-hot-path-alloc -- cold: once per drone, as it mounts
  return {
    ...point(), home: point(), posted: false, down: false, leaving: false, kits: REPAIR.kits,
    calledAt: -1, from: point(), wreck: point(), over: point(), arriveAt: 0, doneAt: 0, backAt: 0, rebuilt: false,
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

export function postRepairer(r: Repairer, at: Point3): void {
  copyPoint(r, at)
  r.posted = true
}

/** On a job (flying to it, mending, or flying home) at `time`. */
export function busy(r: Repairer, time: number): boolean {
  return r.calledAt >= 0 && time < r.backAt
}

function flySeconds(a: Point3, b: Point3): number {
  return Math.max(REPAIR_CREW.minFly, Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / REPAIR_CREW.speed)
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
  const { wreck, over } = best
  wreck.x = x
  wreck.y = y
  wreck.z = z
  copyPoint(over, wreck)
  over.y += REPAIR_CREW.over
  copyPoint(best.from, best)
  best.kits--
  best.calledAt = time
  best.arriveAt = time + flySeconds(best, over)
  best.doneAt = best.arriveAt + REPAIR_CREW.seconds
  best.backAt = best.doneAt + flySeconds(over, best.home)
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

function lerpTo(out: Point3, a: Point3, b: Point3, u: number): void {
  const s = smoothstep(u)
  out.x = a.x + (b.x - a.x) * s
  out.y = a.y + (b.y - a.y) * s
  out.z = a.z + (b.z - a.z) * s
}

/**
 * Where the drone is at `time`, into `out`, and its stage: over its spot shadowing; flying out to the wreck; over it
 * mending; flying home. Bob and tilt are the component's.
 */
export function repairPose(r: Repairer, time: number, out: Point3): RepairStage {
  const { home, over } = r
  if (!busy(r, time) || time < r.calledAt) {
    copyPoint(out, home)
    return REPAIR_STAGE.shadow
  }
  if (time < r.arriveAt) {
    lerpTo(out, r.from, over, (time - r.calledAt) / (r.arriveAt - r.calledAt))
    return REPAIR_STAGE.fly
  }
  if (time < r.doneAt) {
    copyPoint(out, over)
    return REPAIR_STAGE.mend
  }
  lerpTo(out, over, home, (time - r.doneAt) / (r.backAt - r.doneAt))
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
