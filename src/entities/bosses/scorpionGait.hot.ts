import { wrap } from './bossCycle.hot'
import { SCORPION_TAIL } from './bossBodies'
import { SCORPION_BODY } from './scorpionMotion.hot'

/** The Giant Scorpion's tail and walk, pure and allocation-free per frame. Apart from `scorpionMotion.hot.ts`, whose perches the Magma Titan shares, so they load with the desert alone. */

const GAIT = {
  step: 45,
  lift: 50,
  stride: 180,
  /** Cycles per second standing still: it never stops scuttling. */
  idleHz: 0.6,
} as const

export interface TailPose {
  count: number
  /** Joints from the base; index `count` is the stinger's. */
  y: Float32Array
  z: Float32Array
  theta: Float32Array
}

export function createTailPose(): TailPose {
  const n = SCORPION_TAIL.segments + 1
  // eslint-disable-next-line sc/no-hot-path-alloc -- cold: once per boss mount, then laid in place
  return { count: 0, y: new Float32Array(n + 1), z: new Float32Array(n + 1), theta: new Float32Array(n) }
}

/** Only the `live` segments, closed up from the base, so a broken one shortens the tail; then the stinger. */
export function layTail(out: TailPose, live: number, lunge: number, sway: number): TailPose {
  const T = SCORPION_TAIL
  const [baseY, baseZ] = SCORPION_BODY.tailBase
  out.count = live
  out.y[0] = baseY
  out.z[0] = baseZ
  let theta = 0
  for (let k = 0; k < live; k++) {
    theta = T.rest[k] + lunge * T.lunge[k] + sway * (k + 1) * 0.5
    out.theta[k] = theta
    out.y[k + 1] = out.y[k] + Math.cos(theta) * T.segLen
    out.z[k + 1] = out.z[k] + Math.sin(theta) * T.segLen
  }
  out.theta[live] = (live > 0 ? theta + T.stingerBend : 0.3) + lunge * T.stingerLunge
  return out
}

export interface FootStep {
  dz: number
  lift: number
}

/** Alternating tetrapod: legs 0 and 2 on +x step with 1 and 3 on −x. */
export function footStep(out: FootStep, phase: number, leg: number, side: 1 | -1): FootStep {
  const G = GAIT
  const group = (leg + (side > 0 ? 0 : 1)) % 2
  const u = phase + group * Math.PI
  out.dz = -Math.cos(u) * G.step
  out.lift = Math.max(0, Math.sin(u)) * G.lift
  return out
}

/** How far its middle may sit below a crest under it. */
const MAX_BELLY_DIP = 90

/**
 * Its body's height at `x`, `z` facing yaw (`sin`, `cos`), with `centre` the sand there: on the sand under its feet (each
 * foot's into `footGround`), not on a crest under its middle (its belly may brush that).
 */
export function standGround(
  footGround: Float32Array, step: FootStep, gait: number, groundFn: (x: number, z: number) => number,
  x: number, z: number, sin: number, cos: number, centre: number,
): number {
  const feet = SCORPION_BODY.feet
  let sum = centre
  for (let s = 0; s < 2; s++) {
    const side = s === 0 ? 1 : -1
    for (let leg = 0; leg < feet.length; leg++) {
      footStep(step, gait, leg, side)
      const lx = side * feet[leg][0]
      const lz = feet[leg][1] + step.dz
      const g = groundFn(x + lx * cos + lz * sin, z - lx * sin + lz * cos)
      footGround[s * feet.length + leg] = g
      sum += g
    }
  }
  return Math.max(sum / (2 * feet.length + 1), centre - MAX_BELLY_DIP)
}

/** Gait phase after moving `dist` in `dt` seconds. */
export function advanceGait(phase: number, dist: number, dt: number): number {
  const G = GAIT
  return (phase + (dist / G.stride + dt * G.idleHz) * Math.PI * 2) % (Math.PI * 1e4)
}

/** It looks at the rider, turned `blend` of the way to the way it rides: a three-quarter view of claws and tail. */
export function faceYaw(yawToRider: number, yawHeading: number, blend: number): number {
  return yawToRider + wrap(yawHeading - yawToRider) * blend
}

