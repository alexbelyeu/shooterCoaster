/**
 * A blimp carrying the car over the track's tow (#1426): the Golden Blimp in level 1's finale, or the carrier that stands
 * in for it on a run with no boss over the tow (`TowCarrier.tsx`, a Grand Tour stage, #1501).
 */
import * as THREE from 'three'

/**
 * It flies `ahead` of the car and `above` it, broadside with the local x it centres in the rider's view; it grapples the
 * car as the rails end, its line dropping in `grappleSeconds`. "Hold on!" comes `holdOn` units of track before the tow;
 * the Golden Blimp waits for the tow only when it arrives within `reach`. Beaten on the cable it goes down at once
 * (`BLIMP_CRIPPLED`), still holding the car to the tow's end before it lets go and falls.
 */
export const BLIMP_TOW = { ahead: 520, above: 150, holdOn: 90, reach: 900, grappleSeconds: 0.6, blendTau: 0.7 } as const

/**
 * Beaten on the cable it goes down at once (16 Dec: hovering on to the tow's end read as a blimp that wouldn't die): a
 * `lurch` down at the kill, then a sink that never stops, towards `drop` under its tow place (time constant `sinkTau`),
 * its nose going over to `pitch` in `pitchSeconds`. It still holds the car; it lets go and falls at the rails.
 */
export const BLIMP_CRIPPLED = { lurch: 60, lurchSeconds: 0.4, drop: 110, sinkTau: 2.5, pitch: 0.45, pitchSeconds: 1.2 } as const

/** How far under its tow place a blimp beaten `since` seconds ago on the cable has sunk (0 at the kill, under `drop`). */
export function crippledDrop(since: number): number {
  if (since <= 0) return 0
  const { lurch, lurchSeconds, drop, sinkTau } = BLIMP_CRIPPLED
  const l = Math.min(1, since / lurchSeconds)
  const lurched = lurch * (1 - (1 - l) * (1 - l))
  return lurched + (drop - lurch) * (1 - Math.exp(-Math.max(0, since - lurchSeconds) / sinkTau))
}

/** How far its nose has gone over (radians), `since` seconds after it was beaten on the cable. */
export function crippledPitch(since: number): number {
  if (since <= 0) return 0
  const { pitch, pitchSeconds } = BLIMP_CRIPPLED
  const p = Math.min(1, since / pitchSeconds)
  return pitch * p * (2 - p)
}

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
