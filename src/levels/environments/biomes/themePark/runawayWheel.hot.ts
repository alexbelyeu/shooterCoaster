/** The runaway wheel's pose each frame (#1372), from its plan (`runawayWheel.ts`): allocation-free, filled into `out`. */
import { MathUtils } from 'three'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { SpillRing } from '@/entities/spawning/spill'
import { ROLL_HUB, RUNAWAY, RUNAWAY_WHEEL, STAND_HUB, type RollPath, type RunawayRoll, type StallHit } from './runawayWheel'

/** 0 at the snap, 1 at rest; outside 0..1 before and after. */
export function rollPhase(roll: RunawayRoll, ridden: number): number {
  return (ridden - roll.from) / (roll.to - roll.from)
}

/** Units along its path: none through the snap, then gathering speed and slowing to rest against the carousel. */
export function rollTravel(roll: RunawayRoll, u: number): number {
  const p = MathUtils.clamp((u - RUNAWAY.snap) / (1 - RUNAWAY.snap), 0, 1)
  return roll.path.length * p * p * (3 - 2 * p)
}

export interface WheelPose {
  /** The hub. */
  x: number
  y: number
  z: number
  /** About y: 0 on the stand, its plane facing ±z; it rolls toward its local -x. */
  yaw: number
  /** About its rolling direction: the wobble and the rest against the carousel. */
  lean: number
  /** About its axle: travel / radius once it rolls. */
  spin: number
  /** 0 hanging upright, 1 pinned to the rim and folded in toward the hub (as it rolls, they would hit the ground). */
  fold: number
  /** The empty stand's lean, about z. */
  standLean: number
  /** Units along its path. */
  travel: number
}

function pathAt(path: RollPath, travel: number): number {
  return MathUtils.clamp((travel / path.length) * (path.x.length - 1), 0, path.x.length - 1)
}

function lerpAt(a: Float64Array, f: number): number {
  const i = Math.min(Math.floor(f), a.length - 2)
  return a[i] + (a[i + 1] - a[i]) * (f - i)
}

/** Rolling toward heading (dx, dz): the yaw that turns its local -x there. */
function yawOf(dx: number, dz: number): number {
  return Math.atan2(dz, -dx)
}

function wrapPi(a: number): number {
  return a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI))
}

/** Its pose at phase `u` (clamped: on its stand before the snap, at rest after). */
export function wheelPose(roll: RunawayRoll, u: number, groundFn: HeightFunction, out: WheelPose): WheelPose {
  const { path } = roll
  const phase = MathUtils.clamp(u, 0, 1)
  const travel = rollTravel(roll, phase)
  const f = pathAt(path, travel)
  const x = lerpAt(path.x, f)
  const z = lerpAt(path.z, f)
  const startYaw = yawOf(path.dirX[0], path.dirZ[0])
  // Through the snap it drops off its stand and swings round onto its path; then it faces along it.
  const q = MathUtils.smoothstep(phase, 0, RUNAWAY.snap)
  const yaw = phase < RUNAWAY.snap ? startYaw * q : startYaw + wrapPi(yawOf(lerpAt(path.dirX, f), lerpAt(path.dirZ, f)) - startYaw)
  const p = travel / path.length
  out.x = x
  out.z = z
  out.y = groundFn(x, z) + MathUtils.lerp(STAND_HUB, ROLL_HUB, q)
  out.yaw = yaw
  out.lean =
    RUNAWAY.wobble * Math.sin((2 * Math.PI * travel) / RUNAWAY.wobbleLength) * (1 - p) * q +
    RUNAWAY.restLean * MathUtils.smoothstep(p, 0.85, 1)
  out.spin = travel / RUNAWAY_WHEEL.radius
  out.fold = q
  out.standLean = RUNAWAY.standLean * q
  out.travel = travel
  return out
}

/** 0 standing, 1 on its back: a stall goes over as the wheel's rim runs through it. */
export function stallTip(hit: StallHit, travel: number): number {
  return MathUtils.smoothstep(travel, hit.at, hit.at + RUNAWAY.tipLength)
}

/** The rim as it stands at ride distance `ridden`, where its gondolas spill prize balloons from (`spawning/spill.ts`). */
export function spillRing(roll: RunawayRoll, ridden: number, groundFn: HeightFunction, pose: WheelPose, out: SpillRing): SpillRing {
  wheelPose(roll, rollPhase(roll, ridden), groundFn, pose)
  out.x = pose.x
  out.y = pose.y
  out.z = pose.z
  out.radius = RUNAWAY_WHEEL.radius
  out.dirX = -Math.cos(pose.yaw)
  out.dirZ = Math.sin(pose.yaw)
  return out
}
