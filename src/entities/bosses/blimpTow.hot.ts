/**
 * A blimp carrying the car over the track's tow (#1426): the Golden Blimp in level 1's finale, or the carrier that stands
 * in for it on a run with no boss over the tow (`TowCarrier.tsx`, a Grand Tour stage, #1501).
 */
import * as THREE from 'three'
import { BLIMP_LAYOUT } from './bossSpecs'

/**
 * It flies `ahead` of the car and `above` it, broadside with the local x it centres in the rider's view. "Hold on!" comes
 * `holdOn` units of track before the tow, and it is on its tow place from then; its line drops towards the car over the
 * last `drop` units of them (`grappleReach`), so the rider sees the hook come down and take the car as the rails end
 * (#1888). Once the car is back on the rails the carrier reels its line up in `grappleSeconds`. The Golden Blimp waits for
 * the tow only when it arrives within `reach`. Beaten on the cable it goes down at once (`BLIMP_CRIPPLED`), still holding
 * the car to the tow's end before it lets go and falls.
 */
export const BLIMP_TOW = { ahead: 520, above: 150, holdOn: 250, drop: 150, reach: 900, grappleSeconds: 0.6, blendTau: 0.7 } as const

/**
 * Where the hook takes the car, as shares of the tow's cable (the rig's scale): `up` over the rider's eye and `ahead` of
 * it, over the car's nose, so the line runs down from the blimp into the view and the hook is seen to reach the car and
 * lock on rather than vanish overhead.
 */
export const BLIMP_HOOK = { up: 0.1, ahead: 0.5 } as const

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
const _from = new THREE.Vector3()
const _to = new THREE.Vector3()

/**
 * Where it flies on the tow, from the rider's `eye`, the flat heading (`hx`, `hz`) and the camera's `look`: its local x
 * `centre` straight ahead, and as the car's nose dips to set it down, lower by as much, so it keeps its place in the view.
 */
export function towAnchor(out: THREE.Vector3, eye: THREE.Vector3, hx: number, hz: number, look: THREE.Vector3, centre: number): THREE.Vector3 {
  const { ahead, above } = BLIMP_TOW
  const pitchDrop = (ahead * look.y) / Math.max(0.2, Math.hypot(look.x, look.z))
  return out.set(eye.x + hx * ahead + hz * centre, eye.y + above + pitchDrop, eye.z + hz * ahead - hx * centre)
}

/** Where the hook takes the car: over and ahead of the rider's `eye`, along the flat heading (`hx`, `hz`), on a `cable`. */
export function hookPoint(out: THREE.Vector3, eye: THREE.Vector3, hx: number, hz: number, cable: number): THREE.Vector3 {
  const ahead = BLIMP_HOOK.ahead * cable
  return out.set(eye.x + hx * ahead, eye.y + BLIMP_HOOK.up * cable, eye.z + hz * ahead)
}

/**
 * How far down its line the hook has come (0 reeled in, 1 on the car) at the ride's arc share `t`: it starts `drop` (a
 * share of the lap) short of the tow's `from` and eases onto the car as the rails end.
 */
export function grappleReach(t: number, from: number, drop: number): number {
  if (t >= from) return 1
  const x = 1 - (from - t) / drop
  return x <= 0 ? 0 : x * x * (3 - 2 * x)
}

/** Hangs the grapple `line` from `from` (under the gondola) `share` of the way to `to`, the `hook` (if any) on its end. */
export function stretchGrapple(line: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, share: number, hook?: THREE.Object3D): void {
  _line.subVectors(to, from)
  const length = _line.length()
  line.position.copy(from)
  line.quaternion.setFromUnitVectors(UP, _line.divideScalar(length))
  line.scale.set(1, length * share, 1)
  if (!hook) return
  hook.position.copy(from).addScaledVector(_line, length * share)
  hook.quaternion.copy(line.quaternion)
}

/** Hangs a blimp's (`root`) grapple from under its gondola `share` of the way to the hook's place over the car (#1888). */
export function hangGrapple(line: THREE.Object3D, hook: THREE.Object3D, root: THREE.Object3D, eye: THREE.Vector3, hx: number, hz: number, cable: number, share: number): void {
  line.visible = hook.visible = share > 0
  if (!line.visible) return
  root.updateMatrixWorld()
  root.localToWorld(_from.set(BLIMP_LAYOUT.hullX, BLIMP_LAYOUT.gondolaY - 25, 0))
  stretchGrapple(line, _from, hookPoint(_to, eye, hx, hz, cable), share, hook)
}
