/** The view a kill is judged a trick shot in (#2459, `trickShots.ts`): where its target stands on screen, and how soon the ride's turn or run takes it out of view. */
import * as THREE from 'three'
import { gameTime } from '@/core/gameClock'
import type { TrickView } from './trickShots'

/** Game seconds between the views kept to compare with: long enough that a shake of the camera is no turn. */
const SAMPLE_S = 0.2

const older = new THREE.Matrix4()
const newer = new THREE.Matrix4()
let olderAt = -Infinity
let newerAt = -Infinity
const _p = new THREE.Vector3()
let cam = new THREE.Camera()
const _view: TrickView = { depth: 0, leavesIn: Infinity }

/** Each playing frame: keeps a view 0.2 to 0.4 s old. */
export function watchTrickView(camera: THREE.Camera): void {
  cam = camera
  const now = gameTime()
  if (now >= newerAt && now - newerAt < SAMPLE_S) return
  older.copy(newer)
  // A new run's clock starts over: the last run's view says nothing about this one.
  olderAt = now < newerAt ? -Infinity : newerAt
  newer.copy(camera.matrixWorldInverse)
  newerAt = now
}

/** How far from the middle of a view a point is: 1 at the nearest edge, over 1 outside it. */
function edgeIn(view: THREE.Matrix4, at: THREE.Vector3): number {
  _p.copy(at).applyMatrix4(view).applyMatrix4(cam.projectionMatrix)
  return Math.max(Math.abs(_p.x), Math.abs(_p.y))
}

/** A target at `at`, as the rider sees it now (the camera last watched). One object, reused. */
export function trickView(at: THREE.Vector3): TrickView {
  _view.depth = -_p.copy(at).applyMatrix4(cam.matrixWorldInverse).z
  const edge = edgeIn(cam.matrixWorldInverse, at)
  const outward = (edge - edgeIn(older, at)) / (gameTime() - olderAt)
  _view.leavesIn = outward > 0 ? (1 - edge) / outward : Infinity
  return _view
}
