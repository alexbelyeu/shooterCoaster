import * as THREE from 'three'
import { getCollisionTargets, type CollisionTarget } from './CollisionManager'
import { assistWeight, pickAssistTarget } from './aimAssist'
import { driftAt, tapLedTheWind } from './crosswind'
import { windNow } from './crosswind.hot'

// Reused candidate buffers for aim assist (grown on demand, never shrunk).
let _candX: number[] = []
let _candY: number[] = []
let _candW: number[] = []
let _candT: number[] = []
const _p = new THREE.Vector3()
const _edge = new THREE.Vector3()
const _toTarget = new THREE.Vector3()
const _camFwd = new THREE.Vector3()
const _camRight = new THREE.Vector3()

/**
 * Project the point to aim at for a shot fired now to land on `pos` (#1398): in a gust, upwind of it by its drift
 * (`crosswind.ts` `driftAt` of its distance from the camera); between gusts, `pos` itself. Writes NDC to `out`, as `project`.
 * Aim assist snaps to it, and the pacing player (`e2eHook`) leads with it.
 */
export function projectLead(pos: THREE.Vector3, camera: THREE.Camera, wind: number, out: THREE.Vector3): THREE.Vector3 {
  out.copy(pos)
  if (wind !== 0) {
    _camRight.setFromMatrixColumn(camera.matrixWorld, 0)
    out.addScaledVector(_camRight, -driftAt(out.distanceTo(camera.position), wind))
  }
  return out.project(camera)
}

/** Whether a gust's assisted shot may pay "Read the Wind!" (#1473): `findAssistTargetNDC` sets it. */
export interface AssistedShot {
  windReadable: boolean
}

/**
 * Aim assist: find the live enemy (or, with less pull, weapon pickup; never a bystander) whose projected centre is nearest to the
 * pointer (client CSS px) within `radiusPx`, and write its NDC (-1..1, y up) to
 * `out`. Returns false if no enemy is that close. `size` is the canvas rect
 * (R3F `state.size`: left/top/width/height in CSS px).
 * In a gust (#1398) each target stands at its lead (`projectLead`): the snap is judged where the shot would land, and `out`
 * is the lead. `shot.windReadable` says whether the tap itself led the target, upwind of its edge (`tapLedTheWind`): only
 * then may the kill read the wind, since the snap did the leading otherwise.
 */
export function findAssistTargetNDC(
  clientX: number,
  clientY: number,
  camera: THREE.Camera,
  size: { left: number; top: number; width: number; height: number },
  radiusPx: number,
  out: THREE.Vector2,
  shot: AssistedShot,
): boolean {
  if (!(radiusPx > 0) || size.width <= 0 || size.height <= 0) return false
  const targets = getCollisionTargets()
  if (_candX.length < targets.length) {
    _candX = new Array<number>(targets.length * 2).fill(0)
    _candY = new Array<number>(targets.length * 2).fill(0)
    _candW = new Array<number>(targets.length * 2).fill(1)
    _candT = new Array<number>(targets.length * 2).fill(0)
  }
  camera.getWorldDirection(_camFwd)
  const wind = windNow()
  let n = 0
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i]
    const pos = t.getPosition()
    // Dead / unmounted enemies park far below the world.
    if (pos.y < -9000) continue
    _toTarget.copy(pos).sub(camera.position)
    if (_toTarget.dot(_camFwd) <= 0) continue // behind the camera
    projectLead(pos, camera, wind, _p)
    if (_p.z > 1 || Math.abs(_p.x) > 1 || Math.abs(_p.y) > 1) continue
    _candX[n] = size.left + ((_p.x + 1) / 2) * size.width
    _candY[n] = size.top + ((1 - _p.y) / 2) * size.height
    _candW[n] = assistWeight(t.kind)
    _candT[n] = i
    n++
  }
  const i = pickAssistTarget(clientX, clientY, _candX, _candY, n, radiusPx, _candW)
  if (i < 0) return false
  out.set(((_candX[i] - size.left) / size.width) * 2 - 1, -((_candY[i] - size.top) / size.height) * 2 + 1)
  shot.windReadable = wind === 0 || tapLed(clientX, targets[_candT[i]], camera, size, wind)
  return true
}

/** Whether the tap at `clientX` was upwind of `target`'s edge on screen (#1473). */
function tapLed(clientX: number, target: CollisionTarget, camera: THREE.Camera, size: { left: number; width: number }, wind: number): boolean {
  const pos = target.getPosition()
  _camRight.setFromMatrixColumn(camera.matrixWorld, 0)
  _edge.copy(pos).addScaledVector(_camRight, Math.sqrt(target.radiusSq)).project(camera)
  _p.copy(pos).project(camera)
  const centreX = size.left + ((_p.x + 1) / 2) * size.width
  const radiusPx = ((_edge.x - _p.x) / 2) * size.width
  return tapLedTheWind(Math.sign(wind) * (centreX - clientX), radiusPx)
}
