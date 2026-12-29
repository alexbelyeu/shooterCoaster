/**
 * A carrying toucan's flight and its clutch's fall (#1612, level 8; the rules' scores are `toucanCarry.ts` `CLUTCH`).
 * The bird flies its own way for `settle` seconds while it reads the car's speed, then makes its run: out to its side of
 * the rails and in across them to over the point the car reaches `lead` seconds after the drop, `carry` seconds later,
 * and lets the clutch go there. It flies on across for `after` seconds and hands its flight back. The clutch falls onto
 * the rails and hatches its swarm, which scuttles there in short dashes until the car has gone by. Shot in the beak or
 * falling, the clutch bursts (`shootClutch`); the bird shot while it carries lets it fall away unhatched (`shootCarrier`).
 * Times are game seconds, distances world units along the ride (`ArcTable`).
 */
import type { ArcTable } from '@/track/arcLength'
import { pointAtT, tAtDistance } from '@/track/arcLength.hot'
import type { Point3 } from '@/utils/vec3'
import { copyPoint } from '@/utils/vec3.hot'
import { CLUTCH, CLUTCH_STAGE, type Carry, type ClutchStage, type RailPoint } from './toucanCarry'

export const CARRY = {
  settle: 0.3,
  carry: 2.2,
  lead: 2.5,
  after: 1.6,
  /** Over the drop point it lets go at this height; its swing out reaches `swing` to its side and `rise` above that. */
  height: 70,
  swing: 110,
  rise: 25,
  /** The clutch hangs this far under the bird, and falls under `gravity`. */
  hang: 30,
  gravity: 150,
  /** Clutch and spiders sit this far over the rails' line: their undersides, at their drawn size. */
  rest: 15,
  /** Let fall unhatched: how long it falls, drifting off to its side, before it is gone. */
  fallAway: 1.2,
  drift: 70,
  /** The hatched swarm: across and along the rails from the drop, run out to over `scatter` s, then dashes. */
  spread: 22,
  stride: 18,
  scatter: 0.3,
  dash: 0.7,
  dashShare: 0.25,
  dashReach: 14,
  /** Gone once the car is this far past the drop. */
  passed: 10,
} as const

/** The rails' line at ride distance `s` (clamped to the track), interpolated between the table's samples. */
export function railAt(table: ArcTable, s: number, out: RailPoint): RailPoint {
  const i = pointAtT(table, tAtDistance(table, s), out)
  const dx = table.x[i + 1] - table.x[i]
  const dz = table.z[i + 1] - table.z[i]
  const len = Math.hypot(dx, dz)
  out.fx = len > 0 ? dx / len : 0
  out.fz = len > 0 ? dz / len : 1
  return out
}

/** The car's speed along the ride, smoothed: the run is planned on it. */
function readSpeed(c: Carry, sCar: number, dt: number): void {
  if (c.sLast >= 0 && dt > 0) c.speed += (Math.max(0, (sCar - c.sLast) / dt) - c.speed) * Math.min(1, dt * 20)
  c.sLast = sCar
}

/** Picks the drop and the run to it from where the bird is (`pos`). */
function planRun(c: Carry, table: ArcTable, sCar: number, pos: Point3): void {
  c.sDrop = Math.min(sCar + c.speed * (CARRY.carry + CARRY.lead), table.length)
  const { drop, over, swing } = c
  railAt(table, c.sDrop, drop)
  // Right of the rails in plan: up × forward, (fz, -fx).
  const across = (pos.x - drop.x) * drop.fz - (pos.z - drop.z) * drop.fx
  if (across !== 0) c.side = Math.sign(across)
  copyPoint(c.start, pos)
  copyPoint(over, drop)
  over.y += CARRY.height
  copyPoint(swing, over)
  swing.x += drop.fz * c.side * CARRY.swing
  swing.y += CARRY.rise
  swing.z -= drop.fx * c.side * CARRY.swing
  c.runAt = c.age
}

/**
 * The bird's frame: true when it flies the run (`pos` moved, `c.heading` its heading in plan), false when it flies its
 * own way (before the run, after it, or off a ride with no `table`). It lets the clutch go as the run reaches the drop.
 */
export function steerCarrier(c: Carry, table: ArcTable | null, sCar: number, pos: Point3, dt: number): boolean {
  c.age += dt
  readSpeed(c, sCar, dt)
  const flies = flyRun(c, table, sCar, pos)
  copyPoint(c.bird, pos)
  return flies
}

function flyRun(c: Carry, table: ArcTable | null, sCar: number, pos: Point3): boolean {
  if (c.done || !table) return false
  if (c.runAt < 0) {
    if (c.stage !== CLUTCH_STAGE.held || c.age < CARRY.settle) return false
    planRun(c, table, sCar, pos)
  }
  const { start, swing, over } = c
  const t = c.age - c.runAt
  let vx = over.x - swing.x
  let vz = over.z - swing.z
  if (t < CARRY.carry) {
    // A quadratic Bézier from where it was through the swing out to over the drop.
    const u = t / CARRY.carry
    const a = (1 - u) * (1 - u)
    const b = 2 * (1 - u) * u
    const d = u * u
    pos.x = a * start.x + b * swing.x + d * over.x
    pos.y = a * start.y + b * swing.y + d * over.y
    pos.z = a * start.z + b * swing.z + d * over.z
    vx = (1 - u) * (swing.x - start.x) + u * vx
    vz = (1 - u) * (swing.z - start.z) + u * vz
  } else {
    // On across at the speed it arrived with, climbing away.
    const k = t - CARRY.carry
    const v = 2 / CARRY.carry
    pos.x = over.x + vx * v * k
    pos.y = over.y + (15 + 20 * k) * k
    pos.z = over.z + vz * v * k
    if (c.stage === CLUTCH_STAGE.held) letGo(c, CLUTCH_STAGE.falling, over)
    if (t > CARRY.carry + CARRY.after) c.done = true
  }
  c.heading = Math.atan2(vz, vx)
  return true
}

function setStage(c: Carry, stage: ClutchStage): void {
  c.stage = stage
  c.stageAt = c.clock
}

/** The clutch leaves the beak of a bird at `from`. */
function letGo(c: Carry, stage: ClutchStage, from: Point3): void {
  setStage(c, stage)
  copyPoint(c.left, from)
  c.left.y -= CARRY.hang
}

/** The bird is shot. True when it still carried: the clutch falls away unhatched and the kill pays `CLUTCH.dropped`. */
export function shootCarrier(c: Carry): boolean {
  if (c.stage !== CLUTCH_STAGE.held) return false
  letGo(c, CLUTCH_STAGE.dropped, c.bird)
  return true
}

/** The clutch is shot, in the beak or falling: it bursts and no swarm hatches. */
export function shootClutch(c: Carry): void {
  setStage(c, CLUTCH_STAGE.burst)
}

/** What the clutch does this frame (`clutchStep`). */
export const CLUTCH_MOVE = { target: 0, away: 1, hatched: 2, gone: 3 } as const
export type ClutchMove = (typeof CLUTCH_MOVE)[keyof typeof CLUTCH_MOVE]

/**
 * The clutch's frame: `pos` where it is. A target in the beak and falling; hatched the frame it lands (its swarm goes,
 * it goes); let fall unhatched, no target, then gone after `fallAway`.
 */
export function clutchStep(c: Carry, dt: number, pos: Point3): ClutchMove {
  c.clock += dt
  const { stage, drop } = c
  const t = c.clock - c.stageAt
  if (stage === CLUTCH_STAGE.held) {
    copyPoint(pos, c.bird)
    pos.y -= CARRY.hang
    return CLUTCH_MOVE.target
  }
  if (stage !== CLUTCH_STAGE.falling && stage !== CLUTCH_STAGE.dropped) return CLUTCH_MOVE.gone
  copyPoint(pos, c.left)
  pos.y -= 0.5 * CARRY.gravity * t * t
  if (stage === CLUTCH_STAGE.falling) {
    const ground = drop.y + CARRY.rest
    if (pos.y > ground) return CLUTCH_MOVE.target
    pos.y = ground
    setStage(c, CLUTCH_STAGE.hatched)
    return CLUTCH_MOVE.hatched
  }
  // Off to its side of the rails, away from them, tumbling down.
  const drift = c.runAt < 0 ? 0 : CARRY.drift * c.side * t
  pos.x += drop.fz * drift
  pos.z -= drop.fx * drift
  return t < CARRY.fallAway ? CLUTCH_MOVE.away : CLUTCH_MOVE.gone
}

const smooth = (u: number) => u * u * (3 - 2 * u)

/**
 * Spider `i` of a hatched swarm `age` seconds after the hatch: run out from the drop to its spot across and along the
 * rails, then dashing from side to side of it. Returns its yaw (radians about world up) facing back down the rails at the car.
 */
export function swarmPoint(c: Carry, i: number, age: number, pos: Point3): number {
  const { drop } = c
  const lat = (i - (CLUTCH.swarm - 1) / 2) * CARRY.spread
  const along = ((i * 2) % 3 - 1) * CARRY.stride
  const beat = age / CARRY.dash + i * 0.37
  const n = Math.floor(beat)
  const into = Math.min(1, (beat - n) / CARRY.dashShare)
  const from = (n + i) % 2 === 0 ? -1 : 1
  const dash = CARRY.dashReach * from * (1 - 2 * smooth(into))
  const out = smooth(Math.min(1, age / CARRY.scatter))
  const across = (lat + dash) * out
  const ahead = along * out
  // Right of the rails: up × forward.
  pos.x = drop.x + drop.fx * ahead + drop.fz * across
  pos.y = drop.y + CARRY.rest
  pos.z = drop.z + drop.fz * ahead - drop.fx * across
  return Math.atan2(drop.fx, drop.fz)
}

/** A hatched spider is gone once the car is `passed` beyond the drop. */
export function swarmPassed(c: Carry, sCar: number): boolean {
  return sCar > c.sDrop + CARRY.passed
}
