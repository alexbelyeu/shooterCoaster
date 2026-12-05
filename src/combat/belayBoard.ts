/**
 * Belay duty's runtime (#1391): the climbers in play and the pests hunting them, under the rules of pure `belay.ts`.
 * `Climber.tsx` registers each climber and writes where it is every frame; a pest (`useBelayHunt`) claims one as it lands,
 * is steered to them by `steerHunt`, and is reported shot by `shootHunt`. A save scores and a whipper breaks the combo here.
 */
import { useGameStore } from '@/store/useGameStore'
import { eventBus } from '@/core/EventBus'
import {
  BELAY, BELAY_SAVED_EVENT, BELAY_WHIPPER_EVENT, approachProgress, arrivalSeconds, distance, floorDistance, inDanger, lostSight, pickClimber,
  type BelayEvent, type Point,
} from './belay'
import { breakCombo } from './comboRuntime.hot'

export interface BelayClimber {
  id: string
  /** Where it is: its `Climber` writes it every frame. */
  x: number
  y: number
  z: number
  wall: unknown
  free: boolean
  /** On the rider's screen: its `Climber` writes it every frame. */
  inView: boolean
  /** A pest is hunting it. */
  hunted: boolean
  saved: boolean
  /** Game time it peeled off (a whipper), or -1. */
  whippedAt: number
  /** Game time it was saved, or -1: it waves. */
  savedAt: number
  /** Its hunter is within `BELAY.dangerRadius`: the chevron blinks. */
  danger: boolean
}

export interface Hunt {
  pest: string
  /** Null once its climber has gone (shot by the rider, or topped out): the pest holds where it was. */
  climber: BelayClimber | null
  onWall: boolean
  sx: number
  sy: number
  sz: number
  startedAt: number
  /** Game time its climber was last on the rider's screen. */
  seenAt: number
  arrival: number
  /** Where the pest is on its approach, written by `steerHunt`. */
  x: number
  y: number
  z: number
  /** Over: arrived (a whipper), shot, or its climber gone or lost from sight. */
  over: boolean
}

const climbers: BelayClimber[] = []
const hunts = new Map<string, Hunt>()

/** Test hook (`__SC_TEST__.belayHunting`, the smoke's ride): false and no pest claims a climber, so one stays on its wall to be checked. */
export const belayHunting = { on: true }

export function registerClimber(id: string, wall: unknown): BelayClimber {
  const c: BelayClimber = { id, x: 0, y: -10000, z: 0, wall, free: false, inView: false, hunted: false, saved: false, whippedAt: -1, savedAt: -1, danger: false }
  climbers.push(c)
  return c
}

export function unregisterClimber(c: BelayClimber): void {
  const i = climbers.indexOf(c)
  if (i >= 0) climbers.splice(i, 1)
  for (const h of hunts.values()) if (h.climber === c) endHunt(h)
}

/** Its hunt, if `pest` claims a free climber in reach of `at` (`wall`: the wall it is on, null on the floor). */
export function claimClimber(pest: string, at: Point, wall: unknown, time: number): Hunt | null {
  if (!belayHunting.on) return null
  const i = pickClimber(at, wall, climbers)
  if (i < 0) return null
  const c = climbers[i]
  const onWall = wall !== null
  c.free = false
  c.hunted = true
  const hunt: Hunt = {
    pest, climber: c, onWall, sx: at.x, sy: at.y, sz: at.z, startedAt: time, seenAt: time,
    arrival: arrivalSeconds(onWall ? distance(at, c) : floorDistance(at, c), onWall), x: at.x, y: at.y, z: at.z, over: false,
  }
  hunts.set(pest, hunt)
  return hunt
}

/**
 * Moves the hunt's pest along its approach to `time` (into `hunt.x/y/z`): from where it claimed its climber to `BELAY.gap`
 * short of them, on their side. Arriving is a whipper. A climber the rider has lost sight of is given up (`lostSight`).
 */
export function steerHunt(hunt: Hunt, time: number): void {
  const c = hunt.climber
  if (hunt.over || !c) return
  if (c.inView) hunt.seenAt = time
  else if (lostSight(hunt.seenAt, time)) {
    endHunt(hunt)
    return
  }
  let dx = hunt.sx - c.x
  let dy = hunt.onWall ? hunt.sy - c.y : 0
  let dz = hunt.sz - c.z
  const len = Math.hypot(dx, dy, dz) || 1
  dx = c.x + (dx / len) * BELAY.gap
  dy = (hunt.onWall ? c.y + (dy / len) * BELAY.gap : hunt.sy)
  dz = c.z + (dz / len) * BELAY.gap
  const k = approachProgress(time - hunt.startedAt, hunt.arrival)
  hunt.x = hunt.sx + (dx - hunt.sx) * k
  hunt.y = hunt.sy + (dy - hunt.sy) * k
  hunt.z = hunt.sz + (dz - hunt.sz) * k
  c.danger = inDanger(hunt.onWall ? distance(hunt, c) : floorDistance(hunt, c))
  if (k >= 1) settle(hunt, true, time)
}

/** The hunting pest was shot: saves its climber. */
export function shootHunt(pest: string, time: number): void {
  const hunt = hunts.get(pest)
  if (hunt && !hunt.over) settle(hunt, false, time)
}

/** The pest is gone (unmounted): its hunt ends, freeing its climber. */
export function releaseHunt(pest: string): void {
  const hunt = hunts.get(pest)
  if (!hunt) return
  endHunt(hunt)
  hunts.delete(pest)
}

/**
 * A hunt's end: its pest reached its climber (`arrived`) → a whipper; shot before that → saved. Any kill on the way counts:
 * the rider who picks the pest off as it lands, right beside a figure they must not hit, has done the job.
 */
function settle(hunt: Hunt, arrived: boolean, time: number): void {
  const c = hunt.climber
  if (!c) return
  if (arrived) c.whippedAt = time
  else {
    c.saved = true
    c.savedAt = time
  }
  endHunt(hunt)
  const store = useGameStore.getState()
  const event: BelayEvent = { climber: c.id, position: { x: c.x, y: c.y, z: c.z }, points: arrived ? 0 : BELAY.saveBonus }
  if (!arrived) {
    store.saveClimber(BELAY.saveBonus)
    eventBus.emit(BELAY_SAVED_EVENT, event)
  } else {
    store.addWhipper()
    breakCombo()
    eventBus.emit(BELAY_WHIPPER_EVENT, event)
  }
}

function endHunt(hunt: Hunt): void {
  hunt.over = true
  const c = hunt.climber
  if (!c) return
  c.hunted = false
  c.danger = false
  c.free = !c.saved && c.whippedAt < 0
  hunt.climber = null
}
