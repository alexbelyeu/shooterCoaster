import * as THREE from 'three'
import { getCollisionTargets } from './CollisionManager'
import { assistWeight, pickAssistTarget } from './aimAssist'
import { bendAt } from './crosswind'
import { windNow } from './crosswind.hot'

// Reused candidate buffers for aim assist (grown on demand, never shrunk).
let _candX: number[] = []
let _candY: number[] = []
let _candW: number[] = []
const _p = new THREE.Vector3()
const _toTarget = new THREE.Vector3()
const _camFwd = new THREE.Vector3()
const _camRight = new THREE.Vector3()

/**
 * Aim assist: find the live enemy (or, with less pull, weapon pickup; never a bystander) whose projected centre is nearest to the
 * pointer (client CSS px) within `radiusPx`, and write its NDC (-1..1, y up) to
 * `out`. Returns false if no enemy is that close. `size` is the canvas rect
 * (R3F `state.size`: left/top/width/height in CSS px).
 * In a gust (#1398) each target stands at its lead, the point to aim at for the bent shot to land on it (upwind of it by
 * `bendAt` of its distance): the snap is judged where the shot would land, and `out` is the lead.
 */
export function findAssistTargetNDC(
  clientX: number,
  clientY: number,
  camera: THREE.Camera,
  size: { left: number; top: number; width: number; height: number },
  radiusPx: number,
  out: THREE.Vector2,
): boolean {
  if (!(radiusPx > 0) || size.width <= 0 || size.height <= 0) return false
  const targets = getCollisionTargets()
  if (_candX.length < targets.length) {
    _candX = new Array<number>(targets.length * 2).fill(0)
    _candY = new Array<number>(targets.length * 2).fill(0)
    _candW = new Array<number>(targets.length * 2).fill(1)
  }
  camera.getWorldDirection(_camFwd)
  const wind = windNow()
  _camRight.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(-Math.sign(wind))
  let n = 0
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i]
    const pos = t.getPosition()
    // Dead / unmounted enemies park far below the world.
    if (pos.y < -9000) continue
    _toTarget.copy(pos).sub(camera.position)
    if (_toTarget.dot(_camFwd) <= 0) continue // behind the camera
    _p.copy(pos)
    if (wind !== 0) _p.addScaledVector(_camRight, bendAt(_toTarget.length(), wind))
    _p.project(camera)
    if (_p.z > 1 || Math.abs(_p.x) > 1 || Math.abs(_p.y) > 1) continue
    _candX[n] = size.left + ((_p.x + 1) / 2) * size.width
    _candY[n] = size.top + ((1 - _p.y) / 2) * size.height
    _candW[n] = assistWeight(t.kind)
    n++
  }
  const i = pickAssistTarget(clientX, clientY, _candX, _candY, n, radiusPx, _candW)
  if (i < 0) return false
  out.set(((_candX[i] - size.left) / size.width) * 2 - 1, -((_candY[i] - size.top) / size.height) * 2 + 1)
  return true
}
