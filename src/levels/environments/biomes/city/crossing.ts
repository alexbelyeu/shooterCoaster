import type { PerchSpec } from '@/entities/spawning/perch'
import { STREET_GRID } from './config'

/**
 * Don't Walk (#1405), level 7's shoot-to-trigger set piece, pure: a crosswalk over the launch avenue (z = 600) at the
 * cross street that opens just past the station launch's corner (x = 120, the rails turn north at x = -120), dead ahead of the
 * car as it launches east. "Street March!" files across it on WALK while the avenue's cars wait at the red; shoot the signal
 * on the corner and it shows the hand: the cars pull away through the crossing and knock flat the bots still on the road,
 * and the bots on a kerb wait for the light. The avenue runs along x, so the crosswalk runs along z. It stands in the cross
 * street's mouth, so its kerbs are clear of the towers; nothing crosses the rails (the lanes there start 44 off them).
 */

/** The crosswalk's centre; its stripes span the road `ROAD_HALF` either side along z, `WALK_HALF` wide along x. */
export const CROSSING = { x: 96, z: 600, y: 0 } as const
export const ROAD_HALF = STREET_GRID.street / 2
export const WALK_HALF = 8
/** How far a bot walks either way of the centre: across the road and onto both kerbs. */
export const MARCH_REACH = ROAD_HALF + 22
/** The signal's pole, on the north-west kerb, nearer the rider than the crossing; its head faces the rider (-x). */
export const SIGNAL = { x: 84, z: 562, height: 64, hitRadius: 24 } as const
/**
 * The signal can be shot only from within this of its head and only from the launch avenue (`signalInReach`): the car
 * launches straight down the avenue at the crossing. Anywhere else (the lift, the drop) the crossing is behind towers
 * or the rider's shoulder, and a flip there played out unseen (#1500).
 */
export const SIGNAL_REACH = 800
/** The rider is on the launch avenue (its centre line z = 600) while its z is over this: the corner north starts at x = -240. */
const ON_AVENUE_Z = 580
/** Seconds the hand shows: the bots on a kerb wait that long, then go on (and drop through the street, `STREET_DROP`). */
export const HAND_SECONDS = 6
/** Cars held at the red, per lane: the first stops `STOP` short of the crossing's centre, the rest `CAR_GAP` behind. */
export const HELD_PER_LANE = 3
const STOP = WALK_HALF + 14
const CAR_GAP = 22
/** A released car's pull-away (units/s²) up to its lane's speed. */
const ACCEL = 70
/** A car knocks a bot on the crosswalk's road flat within this of its centre: along its lane (the car's half length and the bot's depth) and across (the sign's half width). */
const KNOCK = { along: 14, across: 24 } as const

/** Which lanes cross it and where its run meets it: a run along x over the crossing's z band. */
export interface LaneRun {
  x: number
  z: number
  dx: number
  dz: number
  length: number
}

/** The signal's state for this run, reset when the level mounts: the game time it showed the hand (-1 while it shows WALK). */
export const crossingSignal = { flippedAt: -1 }

export function resetCrossing(): void {
  crossingSignal.flippedAt = -1
}

/** Seconds since the hand came up, or -1 while it shows WALK. */
export function sinceFlip(now: number): number {
  return crossingSignal.flippedAt < 0 ? -1 : now - crossingSignal.flippedAt
}

/** Whether a spawn spot is one of the crossing's (the march's perch below). */
export function onCrossing(x: number, z: number): boolean {
  return Math.abs(x - CROSSING.x) <= WALK_HALF && Math.abs(z - CROSSING.z) <= MARCH_REACH
}

/** Whether a bot `along` the crosswalk (z from its centre) stands on the road, not on a kerb. */
export function onRoad(along: number): boolean {
  return Math.abs(along) < ROAD_HALF
}

/** "Street March!"'s spots (`EnemyWave.perch`): spread evenly along the crosswalk from kerb to kerb, within its stripes. */
export const CROSSING_PERCH: PerchSpec = {
  x: CROSSING.x,
  z: CROSSING.z,
  yaw: -Math.PI / 2,
  halfLength: MARCH_REACH,
  halfWidth: WALK_HALF,
  y: CROSSING.y,
  lift: 0,
  rise: 0,
  railClear: 40,
}

/** How far along a run (from its start) the crossing's centre line is, or -1 when the run doesn't pass over it. */
export function crossingOnRun(r: LaneRun): number {
  if (r.dz !== 0 || Math.abs(r.z - CROSSING.z) >= ROAD_HALF) return -1
  const s = (CROSSING.x - r.x) * r.dx
  return s > 0 && s < r.length ? s : -1
}

/** Where the held cars of a run that crosses at `at` wait, nearest the stop line first (none sunk under the road at the run's start). */
export function heldQueue(at: number): number[] {
  const out: number[] = []
  for (let i = 0; i < HELD_PER_LANE && at - STOP - i * CAR_GAP > 0; i++) out.push(at - STOP - i * CAR_GAP)
  return out
}

/** How far a held car has gone `dt` seconds after the release, pulling away to `speed`. */
export function releaseTravel(dt: number, speed: number): number {
  if (dt <= 0) return 0
  const ramp = speed / ACCEL
  return dt < ramp ? 0.5 * ACCEL * dt * dt : 0.5 * speed * ramp + speed * (dt - ramp)
}

/** Whether the rider at (x, y, z) is near enough the signal's head to shoot it (`SIGNAL_REACH`). */
export function signalInReach(x: number, y: number, z: number, groundY: number): boolean {
  // Only on the avenue: past the launch straight's end the car turns north up the lift, the crossing behind its shoulder.
  if (z < ON_AVENUE_Z) return false
  const dx = x - SIGNAL.x
  const dy = y - groundY - SIGNAL.height
  const dz = z - SIGNAL.z
  return dx * dx + dy * dy + dz * dz < SIGNAL_REACH * SIGNAL_REACH
}

/**
 * Whether a car at (carX, carZ) on a lane along x knocks over a bot at (botX, botZ): only a bot on the crosswalk's road,
 * never one waiting on a kerb (its row runs east of the stripes) or anything else low over the avenue.
 */
export function knocks(carX: number, carZ: number, botX: number, botZ: number): boolean {
  return (
    Math.abs(botX - CROSSING.x) <= WALK_HALF &&
    onRoad(botZ - CROSSING.z) &&
    Math.abs(carX - botX) < KNOCK.along &&
    Math.abs(carZ - botZ) < KNOCK.across
  )
}
