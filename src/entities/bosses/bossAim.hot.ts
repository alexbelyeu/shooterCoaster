import * as THREE from 'three'
import { followHeading, type FlatDir } from './bossCycle.hot'
import { sightClear, type HeightFunction } from '@/utils/terrainNoise'
import type { PerchInput } from './scorpionMotion.hot'

/** The camera's view direction flat on the ground, unit length (-z when it looks straight up or down). */
export function flatForward(camera: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 {
  camera.getWorldDirection(out)
  out.y = 0
  if (out.lengthSq() < 1e-6) out.set(0, 0, -1)
  return out.normalize()
}

const _fwd = new THREE.Vector3()
/** The rider's flat look as `aimAtRider` last read it, not eased: unit, y 0. */
export const riderLook: Readonly<THREE.Vector3> = _fwd

/** Each frame: the camera's position into `cam`, its heading eased through the loops into `aim`, both into `input` for `pickPerch`. */
export function aimAtRider(camera: THREE.Object3D, cam: THREE.Vector3, aim: { heading: FlatDir; headed: boolean }, input: PerchInput, dt: number): void {
  camera.getWorldPosition(cam)
  flatForward(camera, _fwd)
  followHeading(aim.heading, _fwd.x, _fwd.z, dt, !aim.headed)
  aim.headed = true
  input.camera.x = cam.x
  input.camera.z = cam.z
  input.forwardX = aim.heading.x
  input.forwardZ = aim.heading.z
}

/** The camera's pitch from its world direction `dir`: rise over run, 0 when it looks straight up or down. */
export function lookSlope(dir: { x: number; y: number; z: number }): number {
  const run = Math.hypot(dir.x, dir.z)
  return run > 1e-3 ? dir.y / run : 0
}

/** How a flying boss keeps in frame (#966): `above` the point the camera looks at, the look's slope held to `maxLookSlope`, never under `minClearance` over the ground. */
export interface FrameRule {
  above: number
  minClearance: number
  maxLookSlope: number
}

/**
 * A flying boss's anchor `ahead` of the camera on the rider's heading `h` and `side` across it (to the right): `rule.above`
 * the point the camera looks at that far ahead, `slope` being its pitch as rise over run (`lookSlope()`, 0 for a level look).
 * The Helicopter and the Kite Fortress share it, so `bossFramedShare` reads one rule.
 */
export function frameAnchor(out: THREE.Vector3, cam: THREE.Vector3, h: FlatDir, ahead: number, side: number, rule: FrameRule, ground: HeightFunction, slope = 0): THREE.Vector3 {
  out.set(cam.x + h.x * ahead - h.z * side, 0, cam.z + h.z * ahead + h.x * side)
  const s = Math.min(Math.max(slope, -rule.maxLookSlope), rule.maxLookSlope)
  out.y = Math.max(cam.y + s * ahead + rule.above, ground(out.x, out.z) + rule.minClearance)
  return out
}

/** How far a defeated flying boss has fallen `t` s after its defeat, under `gravity`. */
export function fallDrop(t: number, gravity: number): number {
  return t <= 0 ? 0 : 0.5 * gravity * t * t
}

/** Sixteen samples and no margin stepped over the crests of dunes the terrain's triangles draw (#1059). */
const SIGHT_STEP = 25
const SIGHT_SAMPLES_MAX = 100
const SIGHT_MARGIN = 30

const _seen = new THREE.Vector3()

/** Whether the rider (`cam`, `camera`'s position) sees a point: within `ndc` of the middle of the view, no dune between. */
export function pointInFrame(camera: THREE.Camera, cam: THREE.Vector3, groundFn: HeightFunction, x: number, y: number, z: number, ndc: number): boolean {
  _seen.set(x, y, z).project(camera)
  if (!(_seen.z < 1 && Math.abs(_seen.x) < ndc && Math.abs(_seen.y) < ndc)) return false
  const samples = Math.min(SIGHT_SAMPLES_MAX, Math.max(16, Math.ceil(Math.hypot(x - cam.x, z - cam.z) / SIGHT_STEP)))
  return sightClear(groundFn, cam.x, cam.y, cam.z, x, y, z, samples, SIGHT_MARGIN)
}

/** An angle (rad) within half a turn of 0. */
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** `current` turned `k` (0..1) of the shortest way to `target`. */
export function approachAngle(current: number, target: number, k: number): number {
  return current + wrap(target - current) * k
}
