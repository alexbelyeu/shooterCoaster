import type { PerchSpec } from '@/entities/spawning/perch'
import { STREET_GRID } from './config'

/**
 * Don't Walk (#1405), level 7's shoot-to-trigger set piece, pure: a crosswalk over the street x = 600 that the car runs
 * straight down after the first drop (z -430 to -740, then the rails turn west at z = -840), just past that corner, so it
 * stands dead ahead for the whole straight (#1500: at the avenue's crossing the payoff played out behind the rider).
 * "Street March!" files across it on WALK while the street's cars wait at the red; shoot the signal on the near kerb and
 * it shows the hand: the cars pull away through the crossing and knock flat the bots still on the road, and the bots on a
 * kerb wait for the light. The street runs along z, so the crosswalk runs along x.
 */

/**
 * The crosswalk's centre; its stripes span the road `ROAD_HALF` either side along x, `WALK_HALF` wide along z. Its z is in
 * the gap between the east kerb's towers and just north of the west kerb's, so the kerbs' bots stand clear of both.
 */
export const CROSSING = { x: 600, z: -961, y: 0 } as const
export const ROAD_HALF = STREET_GRID.street / 2
export const WALK_HALF = 8
/** How far a bot walks either way of the centre: across the road and onto both kerbs (narrow: towers line them). */
export const MARCH_REACH = ROAD_HALF + 10
/** The signal's pole, on the open west kerb, nearer the rider than the crossing; its head faces the rider (+z). */
export const SIGNAL = { x: 560, z: -930, height: 64, hitRadius: 24 } as const
/**
 * The signal can be shot only from within this of its head: from the straight down x = 600, where the car looks down the
 * street at the crossing. Before it (the avenue, the drop) the crossing is hidden behind the towers, and a flip there
 * played out unseen (#1500).
 */
export const SIGNAL_REACH = 480
/** Seconds the hand shows: the bots on a kerb wait that long, then go on (and drop through the street, `STREET_DROP`). */
export const HAND_SECONDS = 6
/** Cars held at the red, per lane: the first stops `STOP` short of the crossing's centre, the rest `CAR_GAP` behind. */
export const HELD_PER_LANE = 3
const STOP = WALK_HALF + 14
const CAR_GAP = 22
/** A released car's pull-away (units/s²) up to its lane's speed: brisk, the rider is past the crossing ~1 s after the flip. */
const ACCEL = 220
/** A car knocks a bot on the crosswalk's road flat within this of its centre: along its lane (the car's half length and the bot's depth) and across (the sign's half width). */
const KNOCK = { along: 14, across: 24 } as const

/** Which lanes cross it and where its run meets it: a run along z over the crossing's x band. */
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
  return Math.abs(z - CROSSING.z) <= WALK_HALF && Math.abs(x - CROSSING.x) <= MARCH_REACH
}

/** Whether a bot `along` the crosswalk (x from its centre) stands on the road, not on a kerb. */
export function onRoad(along: number): boolean {
  return Math.abs(along) < ROAD_HALF
}

/** "Street March!"'s spots (`EnemyWave.perch`): spread evenly along the crosswalk from kerb to kerb, within its stripes. */
export const CROSSING_PERCH: PerchSpec = {
  x: CROSSING.x,
  z: CROSSING.z,
  yaw: 0,
  halfLength: MARCH_REACH,
  halfWidth: WALK_HALF,
  y: CROSSING.y,
  lift: 0,
  rise: 0,
  railClear: 40,
}

/** How far along a run (from its start) the crossing's centre line is, or -1 when the run doesn't pass over it. */
export function crossingOnRun(r: LaneRun): number {
  if (r.dx !== 0 || Math.abs(r.x - CROSSING.x) >= ROAD_HALF) return -1
  const s = (CROSSING.z - r.z) * r.dz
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
  const dx = x - SIGNAL.x
  const dy = y - groundY - SIGNAL.height
  const dz = z - SIGNAL.z
  return dx * dx + dy * dy + dz * dz < SIGNAL_REACH * SIGNAL_REACH
}

/**
 * Whether a car at (carX, carZ) on a lane along z knocks over a bot at (botX, botZ): only a bot on the crosswalk's road,
 * never one waiting on a kerb (its row runs out from the kerb, `kerbSpot`) or anything else low over the street.
 */
export function knocks(carX: number, carZ: number, botX: number, botZ: number): boolean {
  return (
    Math.abs(botZ - CROSSING.z) <= WALK_HALF &&
    onRoad(botX - CROSSING.x) &&
    Math.abs(carZ - botZ) < KNOCK.along &&
    Math.abs(carX - botX) < KNOCK.across
  )
}

/** The waiting row's spacing out from the kerb: half a sign (52 wide), every other bot a step nearer the rider so neighbours never share a plane. */
const KERB_ROW = { gap: 26, nearer: 2.5 } as const

/**
 * Where a crossing bot waits while the hand shows, its offset along x from where it stopped on the kerb: out along the
 * crosswalk's line, away from the road (the kerbs are narrow, so a row along them would stand in the towers), at its
 * place `slot` (0 to 6, from its spot on the crosswalk) in the row.
 */
export function kerbDx(slot: number, side: number): number {
  return side * slot * KERB_ROW.gap
}

/** `kerbDx`'s row's step toward the rider (+z) for place `slot`. */
export function kerbDz(slot: number): number {
  return slot % 2 === 1 ? KERB_ROW.nearer : 0
}
