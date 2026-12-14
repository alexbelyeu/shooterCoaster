/**
 * A blimp carrying the car over the track's tow (#1426): the Golden Blimp in level 1's finale, or the carrier that stands
 * in for it on a run with no boss over the tow (`TowCarrier.tsx`, a Grand Tour stage, #1501).
 */
import * as THREE from 'three'

/**
 * It flies `ahead` of the car and `above` it, broadside with the local x it centres in the rider's view; it grapples the
 * car as the rails end, its line dropping in `grappleSeconds`. "Hold on!" comes `holdOn` units of track before the tow;
 * the Golden Blimp waits for the tow only when it arrives within `reach`. Beaten on the cable, it sags `sag` units and
 * holds the car to the tow's end before it falls.
 */
export const BLIMP_TOW = { ahead: 520, above: 150, holdOn: 90, reach: 900, grappleSeconds: 0.6, blendTau: 0.7, sag: 30, sagPitch: 0.2 } as const

const UP = new THREE.Vector3(0, 1, 0)
const _line = new THREE.Vector3()

/**
 * Where it flies on the tow, from the rider's `eye`, the flat heading (`hx`, `hz`) and the camera's `look`: its local x
 * `centre` straight ahead, and as the car's nose dips to set it down, lower by as much, so it keeps its place in the view.
 */
export function towAnchor(out: THREE.Vector3, eye: THREE.Vector3, hx: number, hz: number, look: THREE.Vector3, centre: number): THREE.Vector3 {
  const { ahead, above } = BLIMP_TOW
  const pitchDrop = (ahead * look.y) / Math.max(0.2, Math.hypot(look.x, look.z))
  return out.set(eye.x + hx * ahead + hz * centre, eye.y + above + pitchDrop, eye.z + hz * ahead - hx * centre)
}

/** Hangs the grapple from `from` (under the gondola) towards the cable's hook `cable` over the `eye`, `share` of the way down. */
export function stretchGrapple(grapple: THREE.Object3D, from: THREE.Vector3, eye: THREE.Vector3, cable: number, share: number): void {
  _line.set(eye.x, eye.y + cable, eye.z).sub(from)
  const length = _line.length()
  grapple.position.copy(from)
  grapple.quaternion.setFromUnitVectors(UP, _line.divideScalar(length))
  grapple.scale.set(1, length * share, 1)
}
