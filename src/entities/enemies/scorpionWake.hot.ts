import * as THREE from 'three'
import { SAND_WAKE, type SandWake } from '../spawning/sandWake'
import { wakePoint } from '../spawning/sandWake.hot'
import { WAKE_FURROW_MOUNDS, WAKE_PLUME_PUFFS } from './desertEnemyAssets'

/** A scorpion's sand wake drawn (#1361, `Scorpion.tsx`): one `InstancedMesh` of lumps posed every frame, allocation-free. */

const MOUND_SPACING = SAND_WAKE.length / WAKE_FURROW_MOUNDS

const _point = { x: 0, y: 0, z: 0 }
const _pos = new THREE.Vector3()
const _scale = new THREE.Vector3()
const _turn = new THREE.Quaternion()
const _up = new THREE.Vector3(0, 1, 0)
const _matrix = new THREE.Matrix4()

function setLump(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number) {
  _pos.set(x, y, z)
  _scale.set(sx, sy, sz)
  mesh.setMatrixAt(i, _matrix.compose(_pos, _turn, _scale))
}

/**
 * The wake's lumps in the enemy's group (its origin at `head`): the furrow's mounds up to the head, fresher and higher
 * near it, then flattening by `settle` (1 standing, 0 gone); the hole and the dust at the head, `dust` of their size.
 * `scale` grows them all with distance (`wakeScale`), so a far wake reads as a ridge and a dust plume, not a speck.
 */
export function poseWake(
  mesh: THREE.InstancedMesh, wake: SandWake, head: THREE.Vector3, d: number, settle: number, dust: number, time: number, scale: number,
) {
  _turn.setFromAxisAngle(_up, -Math.atan2(wake.uz, wake.ux))
  for (let i = 0; i < WAKE_FURROW_MOUNDS; i++) {
    const along = (i + 0.5) * MOUND_SPACING
    const fresh = Math.max(0, 1 - (d - along) / SAND_WAKE.length)
    const shown = along <= d && settle > 0
    wakePoint(wake, along, 0, _point)
    const h = shown ? (6 + 9 * fresh) * settle * scale : 0
    const w = shown ? scale : 0
    setLump(mesh, i, _point.x - head.x, _point.y - head.y + h * 0.3, _point.z - head.z, 14 * w, h, 11 * w)
  }
  const hole = WAKE_FURROW_MOUNDS
  const s = dust * scale
  setLump(mesh, hole, 0, 1.5 - SAND_WAKE.headLift, 0, 22 * s, 4 * s, 22 * s)
  for (let p = 0; p < WAKE_PLUME_PUFFS; p++) {
    // A spray of sand grains thrown up and out from the head, each shrinking to nothing as it falls and thrown again:
    // thrown dust, never a standing stack of balls that hides the furrow behind it (#1451).
    const life = (time * 1.3 + p * 0.618) % 1
    const out = 26 * life * s
    const r = 4.5 * (1 - life) * s
    const a = p * 2.4
    setLump(mesh, hole + 1 + p, Math.cos(a) * out, (4 + 64 * life * (1 - life)) * s, Math.sin(a) * out, r, r, r)
  }
  mesh.instanceMatrix.needsUpdate = true
}
