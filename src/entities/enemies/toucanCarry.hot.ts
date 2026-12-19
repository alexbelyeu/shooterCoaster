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
import { CLUTCH, CLUTCH_STAGE, type Carry } from './toucanCarry'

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

/** A point on the rails and the track's heading there in plan (unit). */
export interface RailPoint {
  x: number
  y: number
  z: number
  fx: number
  fz: number
}

const AT: RailPoint = { x: 0, y: 0, z: 0, fx: 0, fz: 1 }

/** The rails' line at ride distance `s` (clamped to the track), interpolated between the table's samples. */
export function railAt(table: ArcTable, s: number, out: RailPoint): RailPoint {
  const { count } = table
  let lo = 0
  let hi = count - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (table.s[mid] < s) lo = mid
    else hi = mid
  }
  const span = table.s[hi] - table.s[lo]
  const f = span > 0 ? Math.min(1, Math.max(0, (s - table.s[lo]) / span)) : 0
  out.x = table.x[lo] + (table.x[hi] - table.x[lo]) * f
  out.y = table.y[lo] + (table.y[hi] - table.y[lo]) * f
  out.z = table.z[lo] + (table.z[hi] - table.z[lo]) * f
  const dx = table.x[hi] - table.x[lo]
  const dz = table.z[hi] - table.z[lo]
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
function planRun(c: Carry, table: ArcTable, sCar: number, x: number, y: number, z: number): void {
  c.sDrop = Math.min(sCar + c.speed * (CARRY.carry + CARRY.lead), table.length)
  railAt(table, c.sDrop, AT)
  c.px = AT.x
  c.py = AT.y
  c.pz = AT.z
  c.fx = AT.fx
  c.fz = AT.fz
  // Right of the rails in plan: up × forward.
  const rx = AT.fz
  const rz = -AT.fx
  const across = (x - c.px) * rx + (z - c.pz) * rz
  if (across !== 0) c.side = Math.sign(across)
  c.sx = x
  c.sy = y
  c.sz = z
  c.tx = c.px
  c.ty = c.py + CARRY.height
  c.tz = c.pz
  c.cx = c.tx + rx * c.side * CARRY.swing
  c.cy = c.ty + CARRY.rise
  c.cz = c.tz + rz * c.side * CARRY.swing
  c.runAt = c.age
}

/**
 * The bird's frame: true when it flies the run (`pos` moved, `c.heading` its heading in plan), false when it flies its
 * own way (before the run, after it, or off a ride with no `table`). It lets the clutch go as the run reaches the drop.
 */
export function steerCarrier(c: Carry, table: ArcTable | null, sCar: number, pos: { x: number; y: number; z: number }, dt: number): boolean {
  c.age += dt
  readSpeed(c, sCar, dt)
  if (c.done || !table) return holdBird(c, pos)
  if (c.runAt < 0) {
    if (c.stage !== CLUTCH_STAGE.held || c.age < CARRY.settle) return holdBird(c, pos)
    planRun(c, table, sCar, pos.x, pos.y, pos.z)
  }
  const t = c.age - c.runAt
  let vx: number
  let vz: number
  if (t < CARRY.carry) {
    // A quadratic Bézier from where it was through the swing out to over the drop.
    const u = t / CARRY.carry
    const a = (1 - u) * (1 - u)
    const b = 2 * (1 - u) * u
    const d = u * u
    pos.x = a * c.sx + b * c.cx + d * c.tx
    pos.y = a * c.sy + b * c.cy + d * c.ty
    pos.z = a * c.sz + b * c.cz + d * c.tz
    vx = (1 - u) * (c.cx - c.sx) + u * (c.tx - c.cx)
    vz = (1 - u) * (c.cz - c.sz) + u * (c.tz - c.cz)
  } else {
    // On across at the speed it arrived with, climbing away.
    const k = t - CARRY.carry
    const v = 2 / CARRY.carry
    vx = c.tx - c.cx
    vz = c.tz - c.cz
    pos.x = c.tx + vx * v * k
    pos.y = c.ty + (15 + 20 * k) * k
    pos.z = c.tz + vz * v * k
    if (c.stage === CLUTCH_STAGE.held) letGo(c)
    if (t > CARRY.carry + CARRY.after) c.done = true
  }
  c.heading = Math.atan2(vz, vx)
  c.bx = pos.x
  c.by = pos.y
  c.bz = pos.z
  return true
}

function holdBird(c: Carry, pos: { x: number; y: number; z: number }): false {
  c.bx = pos.x
  c.by = pos.y
  c.bz = pos.z
  return false
}

function letGo(c: Carry): void {
  c.stage = CLUTCH_STAGE.falling
  c.stageAt = c.clock
  c.ox = c.tx
  c.oy = c.ty - CARRY.hang
  c.oz = c.tz
}

/** The bird is shot. True when it still carried: the clutch falls away unhatched and the kill pays `CLUTCH.dropped`. */
export function shootCarrier(c: Carry): boolean {
  if (c.stage !== CLUTCH_STAGE.held) return false
  c.stage = CLUTCH_STAGE.dropped
  c.stageAt = c.clock
  c.ox = c.bx
  c.oy = c.by - CARRY.hang
  c.oz = c.bz
  return true
}

/** The clutch is shot, in the beak or falling: it bursts and no swarm hatches. */
export function shootClutch(c: Carry): void {
  c.stage = CLUTCH_STAGE.burst
  c.stageAt = c.clock
}

/** What the clutch does this frame (`clutchStep`). */
export const CLUTCH_MOVE = { target: 0, away: 1, hatched: 2, gone: 3 } as const
export type ClutchMove = (typeof CLUTCH_MOVE)[keyof typeof CLUTCH_MOVE]

/**
 * The clutch's frame: `pos` where it is. A target in the beak and falling; hatched the frame it lands (its swarm goes,
 * it goes); let fall unhatched, no target, then gone after `fallAway`.
 */
export function clutchStep(c: Carry, dt: number, pos: { x: number; y: number; z: number }): ClutchMove {
  c.clock += dt
  const t = c.clock - c.stageAt
  if (c.stage === CLUTCH_STAGE.held) {
    pos.x = c.bx
    pos.y = c.by - CARRY.hang
    pos.z = c.bz
    return CLUTCH_MOVE.target
  }
  if (c.stage === CLUTCH_STAGE.falling) {
    pos.x = c.ox
    pos.z = c.oz
    pos.y = c.oy - 0.5 * CARRY.gravity * t * t
    if (pos.y > c.py + CARRY.rest) return CLUTCH_MOVE.target
    pos.y = c.py + CARRY.rest
    c.stage = CLUTCH_STAGE.hatched
    c.stageAt = c.clock
    return CLUTCH_MOVE.hatched
  }
  if (c.stage === CLUTCH_STAGE.dropped) {
    // Off to its side of the rails, away from them, tumbling down.
    const drift = c.runAt < 0 ? 0 : CARRY.drift * c.side * t
    pos.x = c.ox + c.fz * drift
    pos.y = c.oy - 0.5 * CARRY.gravity * t * t
    pos.z = c.oz - c.fx * drift
    return t < CARRY.fallAway ? CLUTCH_MOVE.away : CLUTCH_MOVE.gone
  }
  return CLUTCH_MOVE.gone
}

const smooth = (u: number) => u * u * (3 - 2 * u)

/**
 * Spider `i` of a hatched swarm `age` seconds after the hatch: run out from the drop to its spot across and along the
 * rails, then dashing from side to side of it. Returns its yaw (radians about world up) facing back down the rails at the car.
 */
export function swarmPoint(c: Carry, i: number, age: number, pos: { x: number; y: number; z: number }): number {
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
  pos.x = c.px + c.fx * ahead + c.fz * across
  pos.y = c.py + CARRY.rest
  pos.z = c.pz + c.fz * ahead - c.fx * across
  return Math.atan2(c.fx, c.fz)
}

/** A hatched spider is gone once the car is `passed` beyond the drop. */
export function swarmPassed(c: Carry, sCar: number): boolean {
  return sCar > c.sDrop + CARRY.passed
}
