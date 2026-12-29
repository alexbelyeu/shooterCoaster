/** State and helpers more than one hook module uses: what <E2EFrameProbe> captured on its last frame, the model player's state and the target tests. */
import { type CollisionTarget, isEnemyTarget } from '@/combat/CollisionManager'
import { GOLDEN_TARGET_ID } from '@/levels/scoring'
import * as THREE from 'three'
import { isBossId } from '../e2eState'

/** Camera, viewport and renderer captured by <E2EFrameProbe> each frame, so non-React test calls can aim and project. */
export const probe = {
  camera: null as THREE.Camera | null,
  size: { width: 1280, height: 720 },
  canvas: null as HTMLCanvasElement | null,
  gl: null as THREE.WebGLRenderer | null,
  scene: null as THREE.Scene | null,
  dpr: 1,
}

/** The rider's gun's material, null while no gun is mounted. Hide this, not the mesh: `WeaponViewModel` sets the mesh's `visible` every frame. */
export function gunMaterial(): THREE.Material | null {
  const gun = probe.scene?.getObjectByName('weapon-viewmodel')
  return gun instanceof THREE.Mesh ? gun.material : null
}

/**
 * `settle()`'s barrier (#1938): <E2EFrameProbe> sets `bump` to a state update of its own; an update joins the canvas's queued
 * ones in one render, so its effect runs once they have committed and resolves `waiting`.
 */
export const settler = { bump: null as (() => void) | null, waiting: [] as (() => void)[] }

/** The model player (`autoFire`): whether it fires, and the gust hits this run it aimed upwind for (`sight().windReads`). */
export const modelPlayer = { autoFire: false, windReads: 0 }
export const _v = new THREE.Vector3()
export const _w = new THREE.Vector3()
export const _toPickup = new THREE.Vector3()
export const _camDir = new THREE.Vector3()
export const _fwd = new THREE.Vector3()
export const _aim = new THREE.Vector3()
export const isBossTarget = (t: CollisionTarget) => isBossId(t.id)

/** Dead/unmounted enemies report a parking position far below the world. */
export function isMounted(t: CollisionTarget) {
  return t.getPosition().y > -9000
}

/** Weapon pickups, a junction's switch, bystanders and the hidden golden target are targets too, but no enemy. */
export function isLive(t: CollisionTarget) {
  return isEnemyTarget(t) && isMounted(t)
}

/** The hidden golden target (#1304), while it is out. */
export function isBonus(t: CollisionTarget) {
  return t.id === GOLDEN_TARGET_ID && isMounted(t)
}

/** NDC of a target if it is in front of the camera and inside the viewport. */
export function onScreenNDC(t: CollisionTarget, camera: THREE.Camera, out: THREE.Vector3): boolean {
  camera.getWorldDirection(_fwd)
  _v.copy(t.getPosition()).sub(camera.position)
  if (_v.dot(_fwd) <= 0) return false
  out.copy(t.getPosition()).project(camera)
  return out.z < 1 && Math.abs(out.x) <= 1 && Math.abs(out.y) <= 1
}

/** The share of the view's half width and height a framed set piece sits inside (#2030). */
export const FRAMED = 0.8

/** Whether the world point `at` is framed: ahead of the camera and inside the middle `FRAMED` of the view, a target yet or not. */
export function framedNDC(at: THREE.Vector3 | null): boolean {
  const camera = probe.camera
  if (!camera || !at) return false
  camera.getWorldDirection(_fwd)
  if (_v.copy(at).sub(camera.position).dot(_fwd) <= 0) return false
  _aim.copy(at).project(camera)
  return _aim.z < 1 && Math.abs(_aim.x) <= FRAMED && Math.abs(_aim.y) <= FRAMED
}
