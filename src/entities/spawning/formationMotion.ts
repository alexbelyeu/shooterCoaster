import type { Vec3 } from '@/utils/vec3'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { ChoreographedFormation, FormationFrame } from './formations'
import { WATER_Y } from './enemyPlacement'

const V_ENTRY_AHEAD = 700
const V_ENTRY_UP = 200
const LINE_ENTRY_DEPTH = 90
const SPIRAL_ENTRY_DEPTH = 30
const SPIRAL_SPIN = Math.PI * 3
const SCHOOL_ENTRY_BACK = 260
const SCHOOL_ENTRY_DEPTH = 40

/**
 * How a member moves once it has entered: the whole group on one XZ heading (`atan2(dz, dx)`) so its shape holds,
 * from when the rider comes within `startWithin` of the group's `anchor` (#472: a group placed far ahead would
 * otherwise march off before the rider gets there), or bobbing at its slot, or hanging in a tunnel's tube, barely
 * moving (#1369: a `tunnel` wave). Absent: the enemy's own wander.
 */
export type FormationMotion = { kind: 'march'; heading: number; anchor: Vec3; startWithin: number } | { kind: 'hold' } | { kind: 'hang' }

/** The group heading of a marching member, else undefined. */
export function marchHeading(motion: FormationMotion | undefined): number | undefined {
  return motion?.kind === 'march' ? motion.heading : undefined
}

/** Whether a member may move from `eye`: false only while its group waits for the rider to reach it. */
export function marchMoving(motion: FormationMotion | undefined, eye: Vec3): boolean {
  if (motion?.kind !== 'march') return true
  const { anchor } = motion
  return Math.hypot(eye.x - anchor.x, eye.y - anchor.y, eye.z - anchor.z) <= motion.startWithin
}

export function entryStart(
  formation: ChoreographedFormation,
  f: FormationFrame,
  position: Vec3,
  groundFn: HeightFunction,
): { from: Vec3; spin: number } {
  switch (formation) {
    case 'v': // from the horizon
      return {
        from: {
          x: position.x + f.forward.x * V_ENTRY_AHEAD,
          y: position.y + V_ENTRY_UP,
          z: position.z + f.forward.z * V_ENTRY_AHEAD,
        },
        spin: 0,
      }
    case 'school': // from under the water, behind its heading
      return {
        from: {
          x: position.x + f.right.x * f.sideSign * SCHOOL_ENTRY_BACK,
          y: WATER_Y - SCHOOL_ENTRY_DEPTH,
          z: position.z + f.right.z * f.sideSign * SCHOOL_ENTRY_BACK,
        },
        spin: 0,
      }
    case 'spiral': // out of the ground under the column
      return {
        from: { x: f.origin.x, y: groundFn(f.origin.x, f.origin.z) - SPIRAL_ENTRY_DEPTH, z: f.origin.z },
        spin: SPIRAL_SPIN,
      }
    case 'ring': // bursting out from the hoop's centre
    case 'column': // streaming out from its head
      return { from: { ...f.origin }, spin: 0 }
    case 'line': // up out of the ground
      return { from: { x: position.x, y: groundFn(position.x, position.z) - LINE_ENTRY_DEPTH, z: position.z }, spin: 0 }
  }
}

/** `anchor`: the group centre its frame was checked in view of from where the rider will be, `startWithin` of that eye. */
export function formationMotion(formation: ChoreographedFormation, f: FormationFrame, anchor: Vec3, startWithin: number): FormationMotion | undefined {
  switch (formation) {
    case 'v':
    case 'line': // at the rider
      return { kind: 'march', heading: Math.atan2(-f.forward.z, -f.forward.x), anchor, startWithin }
    case 'school': // across the track
      return { kind: 'march', heading: Math.atan2(f.right.z * -f.sideSign, f.right.x * -f.sideSign), anchor, startWithin }
    case 'ring':
    case 'column':
      return { kind: 'hold' } // drifting off would break the hoop (or leave the tunnel) before the rider gets there
    case 'spiral':
      return undefined
  }
}

/** Point on an entry path at `t` (0–1, eased out); `spin` unwinds the horizontal offset around `from`. */
export function entryPoint(out: Vec3, from: Vec3, to: Vec3, t: number, spin: number): Vec3 {
  const u = Math.min(Math.max(t, 0), 1)
  const e = 1 - (1 - u) ** 3
  let dx = (to.x - from.x) * e
  let dz = (to.z - from.z) * e
  if (spin !== 0) {
    const a = spin * (1 - e)
    const c = Math.cos(a)
    const s = Math.sin(a)
    const rx = dx * c - dz * s
    dz = dx * s + dz * c
    dx = rx
  }
  out.x = from.x + dx
  out.y = from.y + (to.y - from.y) * e
  out.z = from.z + dz
  return out
}
