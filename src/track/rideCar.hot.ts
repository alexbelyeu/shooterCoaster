import * as THREE from 'three'
import { CAR_TOP_DEPTH } from './carLivery'

/** The share of the frame's height the car takes level with the rails: wide screens, upright phones. */
export const CAR_SHARE = 0.145
export const CAR_SHARE_NARROW = 0.175

/** The furthest the car turns against the view (radians). It hardly rises, so it never climbs into the aim; it may drop away. */
export const CAR_SWING = { rise: 0.02, drop: 0.12, yaw: 0.12, roll: 0.2 }

const ORIGIN = new THREE.Vector3()
const basis = new THREE.Matrix4()
const turn = new THREE.Quaternion()
const angles = new THREE.Euler(0, 0, 0, 'YXZ')

/** `x` eased into a limit of `max` either way. */
const within = (x: number, max: number) => x / (1 + Math.abs(x) / max)

/** How far under the eye the car's top hangs, per unit of `trackScale`: a fixed place in the frame whatever the FOV kicks do. */
export function carDrop(fovDeg: number, aspect: number): number {
  const share = aspect < 1 ? CAR_SHARE_NARROW : CAR_SHARE
  return (1 - 2 * share) * Math.tan((fovDeg * Math.PI) / 360) * CAR_TOP_DEPTH
}

/**
 * The car's heading in the world, into `out`: along the rails (`look`, `up`: the seat's, before the view eases, leans and
 * shakes), within `CAR_SWING` of the `view`. `steady` (reduced motion) fixes it to the view.
 */
export function carHeading(view: THREE.Quaternion, look: THREE.Vector3, up: THREE.Vector3, steady: boolean, out: THREE.Quaternion): THREE.Quaternion {
  out.copy(view)
  if (steady) return out
  turn.setFromRotationMatrix(basis.lookAt(ORIGIN, look, up)).premultiply(out.invert())
  angles.setFromQuaternion(turn)
  angles.set(
    within(angles.x, angles.x > 0 ? CAR_SWING.rise : CAR_SWING.drop),
    within(angles.y, CAR_SWING.yaw),
    within(angles.z, CAR_SWING.roll),
  )
  return out.copy(view).multiply(turn.setFromEuler(angles))
}
