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
 * (#1888). At the tow's end it sets the car down on the rails and lets go (`BLIMP_HANDOFF`). The Golden Blimp waits for
 * the tow only when it arrives within `reach`, and shows its gas cells once its line is `shows` of the way down (#2256). Beaten on the cable it goes down at once (`crippledDrop`), still holding
 * the car to the tow's end before it lets go and crashes.
 */
export const BLIMP_TOW = { ahead: 520, above: 150, holdOn: 250, drop: 150, reach: 900, shows: 0.9, blendTau: 0.7 } as const

/**
 * Where the hook takes the car, as shares of the tow's cable (the rig's scale): `up` over the rider's eye and `ahead` of
 * it, over the car's nose, so the line runs down from the blimp into the view and the hook is seen to reach the car and
 * lock on rather than vanish overhead.
 */
export const BLIMP_HOOK = { up: 0.1, ahead: 0.5 } as const

/**
 * Beaten on the cable it goes down at once (16 Dec: hovering on to the tow's end read as a blimp that wouldn't die): a
 * lurch down at the kill, then a sink that never stops, towards `CRIPPLED_DROP` under its tow place (time constant
 * `SINK_TAU`), its nose going over to `CRIPPLED_PITCH` in `PITCH_SECONDS`. It still holds the car; it lets go and falls at the rails.
 */
export const CRIPPLED_LURCH = 60
export const LURCH_SECONDS = 0.4
export const CRIPPLED_DROP = 110
const SINK_TAU = 2.5
export const CRIPPLED_PITCH = 0.45
export const PITCH_SECONDS = 1.2

/** How far under its tow place a blimp beaten `since` seconds ago on the cable has sunk (0 at the kill, under `CRIPPLED_DROP`). */
export function crippledDrop(since: number): number {
  if (since <= 0) return 0
  const l = Math.min(1, since / LURCH_SECONDS)
  const lurched = CRIPPLED_LURCH * (1 - (1 - l) * (1 - l))
  return lurched + (CRIPPLED_DROP - CRIPPLED_LURCH) * (1 - Math.exp(-Math.max(0, since - LURCH_SECONDS) / SINK_TAU))
}

/** How far its nose has gone over (radians), `since` seconds after it was beaten on the cable. */
export function crippledPitch(since: number): number {
  if (since <= 0) return 0
  const p = Math.min(1, since / PITCH_SECONDS)
  return CRIPPLED_PITCH * p * (2 - p)
}

/**
 * The hand-off back onto the rails (#1890). From `lowers` units before the tow's end the carrier swings its hull to `side`
 * units right of the rider's line of sight and comes down to `clearance` over the ground: the drop off the tow's end pitches
 * the view about 25° down, and over the hill left of the track, at its flying clearance, it would sit above the frame. From
 * the second the car touches the rails the hook holds it `hold` s more, then opens and its line whips `whipUp` units up and
 * away towards the blimp as it reels in over `whipSeconds`. Beaten, the blimp then drifts `back` towards the rider as it
 * falls (time constant `driftTau`) and crashes there: in level 1's finale, clear of the rails
 * and in the view while the car rides on to its turn home (`blimpMotion.test.ts`). Not beaten, it climbs away at `climb`
 * units a second squared.
 */
export const BLIMP_HANDOFF = { lowers: 90, side: 150, clearance: 5, hold: 0.4, whipSeconds: 0.6, whipUp: 60, back: 150, driftTau: 0.7, climb: 50 } as const

/** How far through the whip `since` s after the set-down: 0 still held … 1 reeled in. Fast at first, a whip's crack. */
export function whipProgress(since: number): number {
  const u = Math.min(1, Math.max(0, (since - BLIMP_HANDOFF.hold) / BLIMP_HANDOFF.whipSeconds))
  return 1 - (1 - u) * (1 - u)
}

/** How much of its drift (`back`) a crashing blimp has made, `sinceFall` s after it began to fall: 0 … 1. */
export function crashDrift(sinceFall: number): number {
  return sinceFall <= 0 ? 0 : 1 - Math.exp(-sinceFall / BLIMP_HANDOFF.driftTau)
}

/** How far an escaping blimp has climbed, `since` s after it let go. */
export function escapeClimb(since: number): number {
  return since <= 0 ? 0 : 0.5 * BLIMP_HANDOFF.climb * since * since
}

/** The Golden Blimp's body once it is beaten, null until then: the prize balloons pour from it (#2256, `themePark/PrizeBalloons.tsx`). */
export const beatenBlimp: { root: THREE.Object3D | null } = { root: null }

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

/**
 * Hangs a blimp's (`root`) grapple from under its gondola `share` of the way to the hook's place over the car (#1888). Let
 * go (`whip` > 0, `whipProgress`, #1890), the hook flips open and its end is flung up and away as the line reels in.
 */
export function hangGrapple(line: THREE.Object3D, hook: THREE.Object3D, root: THREE.Object3D, eye: THREE.Vector3, hx: number, hz: number, cable: number, share: number, whip = 0): void {
  const reach = share * (1 - whip)
  line.visible = hook.visible = reach > 0
  if (!line.visible) return
  root.updateMatrixWorld()
  root.localToWorld(_from.set(BLIMP_LAYOUT.hullX, BLIMP_LAYOUT.gondolaY - 25, 0))
  hookPoint(_to, eye, hx, hz, cable)
  const flung = BLIMP_HANDOFF.whipUp * Math.sin(Math.PI * whip)
  _to.set(_to.x + hx * flung, _to.y + 2 * flung, _to.z + hz * flung)
  stretchGrapple(line, _from, _to, reach, hook)
  if (whip > 0) hook.rotateX(Math.PI * whip)
}
