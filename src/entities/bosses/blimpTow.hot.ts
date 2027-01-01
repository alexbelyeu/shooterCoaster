/**
 * A blimp carrying the car over the track's tow (#1426): the Golden Blimp in level 1's finale, or the carrier that stands
 * in for it on a run with no boss over the tow (`TowCarrier.tsx`, a Grand Tour stage, #1501).
 */
import * as THREE from 'three'
import type { LeadTiming } from './bossAim.hot'
import { BLIMP_LAYOUT } from './bossSpecs'

/**
 * A blimp's heading leads the rider's turn by the heading's own lag, so through the finale's helix (a turn every six seconds,
 * #937) it stays in front instead of trailing round behind the rider.
 */
export const BLIMP_HEADING: LeadTiming = { rateTau: 0.6, headingTau: 0.4, lead: 0.4 }

/** Shots pass it and `lineOfSight.ts` sees past it: the cables, and all of a blimp that is no target (`TowCarrier.tsx`). */
export const SEE_THROUGH = { seeThrough: true }

/**
 * It flies `ahead` of the car and `above` it, broadside with the local x it centres in the rider's view. "Hold on!" comes
 * `holdOn` units of track before the tow, and it is on its tow place from then; its line drops towards the car over the
 * last `drop` units of them (`grappleReach`), so the rider sees the hook come down and take the car as the rails end
 * (#1888). At the tow's end it sets the car down on the rails and lets go (`BLIMP_HANDOFF`). The Golden Blimp waits for
 * the tow only when it arrives within `reach`, and shows its gas cells once its line is `shows` of the way down (#2256). Beaten on the cable it goes down at once (`crippledDrop`), still holding
 * the car to the tow's end before it lets go and crashes.
 */
export const BLIMP_TOW = { ahead: 520, above: 150, holdOn: 250, drop: 150, reach: 900, shows: 0.8, blendTau: 0.7 } as const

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
 * The hand-off back onto the rails (#1890). From `lowers` units before the tow's end the Golden Blimp comes down to
 * `clearance` over the ground (`BELLY_DOWN`): the drop off the tow's end pitches the view about 25° down, and at its flying
 * clearance it would sit above the frame. From
 * the second the car touches the rails the hook holds it `hold` s more, then opens and its line whips `whipUp` units up and
 * away towards the blimp as it reels in over `whipSeconds`. Beaten, the blimp then drifts `on` ahead as it
 * falls (time constant `driftTau`) and crashes there: in level 1's finale, clear of the rails
 * and in the view while the car rides on to its turn home (`blimpMotion.test.ts`). Not beaten,
 * the Golden Blimp stays on its tow place and leads the car home (#3024), and the carrier climbs away at `climb` units a second squared.
 */
export const BLIMP_HANDOFF = { lowers: 140, clearance: 5, hold: 0.4, whipSeconds: 0.6, whipUp: 60, on: 100, driftTau: 0.7, climb: 50 } as const

/** How far through the whip `since` s after the set-down: 0 still held … 1 reeled in. Fast at first, a whip's crack. */
export function whipProgress(since: number): number {
  const u = Math.min(1, Math.max(0, (since - BLIMP_HANDOFF.hold) / BLIMP_HANDOFF.whipSeconds))
  return 1 - (1 - u) * (1 - u)
}

/** How much of its drift (`on`) a crashing blimp has made, `sinceFall` s after it began to fall: 0 … 1. */
export function crashDrift(sinceFall: number): number {
  return sinceFall <= 0 ? 0 : 1 - Math.exp(-sinceFall / BLIMP_HANDOFF.driftTau)
}

/** How far the carrier (`TowCarrier.tsx`) has climbed away, `since` s after it let go. */
export function escapeClimb(since: number): number {
  return since <= 0 ? 0 : 0.5 * BLIMP_HANDOFF.climb * since * since
}

/**
 * The Golden Blimp's hold, which the prize balloons come out of (`themePark/PrizeBalloons.tsx`): its body (null when there is
 * no blimp), how many seconds into its hatch's beat it is (`CREW_LOBS`, -1 before), and whether it is beaten and pours the rest (#2256).
 */
export const prizeHold: { root: THREE.Object3D | null; since: number; beaten: boolean } = { root: null, since: -1, beaten: false }

/** When its crew lob each prize balloon at the car (#2359), seconds into the hatch's beat (`BLIMP_HATCH`): mostly as it shuts, so there is always something to shoot. */
export const CREW_LOBS = [2, 2.2, 2.4, 5, 5.2, 5.4, 6.4, 6.8, 7.2, 7.6] as const

/**
 * How it fights to shake the car off (#2359), by the share of the tow ridden: [share, units further ahead, higher, to the
 * right, radians its nose turns away from the rider], eased between. It hauls the car away on its tow place, swoops in close
 * across the view, climbs off with its tail to the rider, then drops low in front of the car, swinging its broadside past, and is on its tow
 * place again as `BELLY_DOWN` takes over for the set-down. Only it moves: the car's own swing is the track's (`rideComfort.ts`).
 */
export const TOW_BEATS = [
  [0.05, 0, 0, 0, 0],
  [0.19, -200, -90, 40, -0.9],
  [0.4, 230, 50, 90, 1],
  [0.6, -190, -200, 40, 0.3],
  [0.75, -190, -200, 40, -0.3],
  [0.87, 0, 0, 0, 0],
] as const

/**
 * The Golden Blimp sets the car down and leads it home from here (#3329), in the terms of `TOW_BEATS`: near, skimming the lawn,
 * leaning its belly to the rider, so it flies lower still and its cells and gondola face him, and, its balloons gone, turned off the
 * hill. On its tow place the rider's dipped view left it behind the score and its own bar.
 */
export const BELLY_DOWN = { ahead: -260, up: -200, turn: 0.7, lean: -0.9 } as const

/** Moves `at`, a blimp's tow place (`towAnchor`, its local x `centre` in the view), by its beat at share `u`, `weight` of it, `low` of the way to `BELLY_DOWN` with `veer` of turn there; returns its turn. */
export function flyBeat(at: THREE.Vector3, u: number, weight: number, hx: number, hz: number, centre: number, low: number, veer: number): number {
  let i = 1
  while (i < TOW_BEATS.length - 1 && u > TOW_BEATS[i][0]) i++
  const a = TOW_BEATS[i - 1]
  const b = TOW_BEATS[i]
  const k = THREE.MathUtils.smoothstep(u, a[0], b[0])
  const held = weight * (1 - low)
  const m = (1 - k) * held
  const n = k * held
  const turn = a[4] * m + b[4] * n + veer
  // It turns about `centre`, so that stays where the rider is looking.
  const across = a[3] * m + b[3] * n + centre * (1 - Math.cos(turn))
  const along = a[1] * m + b[1] * n + BELLY_DOWN.ahead * low - centre * Math.sin(turn)
  at.set(at.x + hx * along - hz * across, at.y + a[2] * m + b[2] * n + BELLY_DOWN.up * low, at.z + hz * along + hx * across)
  return turn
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
  const ahead = BLIMP_TOW.ahead
  const above = BLIMP_TOW.above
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
