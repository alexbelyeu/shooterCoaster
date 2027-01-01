import type { TrackIndex } from '@/levels/environments/shared/trackClearance'
import { clamp01, inWindow, smooth, wrap, type ExposureWindow } from './bossCycle.hot'
import { SCORPION_TAIL } from './bossBodies'

/** The Giant Scorpion's motion, pure and allocation-free per frame. Local frame: +z its head, +y up, +x its left. */

export const SCORPION_BODY = {
  /** [y, z] */
  tailBase: [118, -285] as const,
  /** +x side, mirrored on −x, front to back. */
  hips: [
    [120, 80, 175],
    [130, 80, 85],
    [130, 80, -5],
    [120, 80, -95],
  ] as const,
  /** At rest, [x, z]. */
  feet: [
    [225, 280],
    [250, 120],
    [250, -65],
    [225, -215],
  ] as const,
  kneeRise: 70,
  femurRadius: 17,
  tibiaRadius: 12,
  /** +x arm; `claw` is the palm centre at rest. */
  shoulder: [95, 95, 250] as const,
  elbow: [235, 140, 310] as const,
  claw: [205, 105, 440] as const,
  clawYaw: 0.18,
  wristBack: 75,
  armRadius: 26,
} as const

export const SCORPION_LUNGE = {
  first: 2.2,
  period: 4,
  windupS: 0.55,
  strikeS: 0.2,
  holdS: 0.3,
  recoverS: 0.9,
} as const

export const LUNGE_IMPACT_S = SCORPION_LUNGE.windupS + SCORPION_LUNGE.strikeS

/** Each lunge, from its windup to the end of its recovery. */
export const STRIKE_WINDOW: ExposureWindow = {
  first: SCORPION_LUNGE.first,
  period: SCORPION_LUNGE.period,
  openS: LUNGE_IMPACT_S + SCORPION_LUNGE.holdS + SCORPION_LUNGE.recoverS,
  rampS: 0.2,
}

/**
 * The strike waits for the rider's aim (#1749): a windup holds while the tail is outside the middle `ndc` of the view or the
 * view turns faster than `turn` rad/s; `maxS` keeps strikes coming.
 */
export const STRIKE_HOLD = { ndc: 0.5, turn: 0.35, maxS: 2 } as const

/** Where it stands: [ahead, side] on the rider's look, side + to the right; `on` while it holds that spot. */
export interface Stand {
  ahead: number
  side: number
  on: boolean
  /** How long it has stood too near with a spot farther off clear, s (`STAND.backAfterS`). */
  backS: number
}

/** The spot `stand` is for a rider at `camX`, `camZ` looking along `lookX`, `lookZ` now. */
export function standAt(out: { x: number; z: number }, stand: { ahead: number; side: number }, camX: number, camZ: number, lookX: number, lookZ: number): void {
  // Right of a heading (fx, fz) is (−fz, fx).
  out.x = camX + lookX * stand.ahead - lookZ * stand.side
  out.z = camZ + lookZ * stand.ahead + lookX * stand.side
}

/** A rider's place and look (unit XZ) at one frame. */
export interface RiderView {
  x: number
  z: number
  lookX: number
  lookZ: number
}

/**
 * Moves `at` as the rider's view moved from `was` to (`x`, `z`) looking along (`lookX`, `lookZ`), so it keeps its place in the
 * picture (#2910), and `was` on to that view. Easing after a perch that swings with the look trails it by the turn times the ease:
 * most of an upright phone's half width in level 2's slalom.
 */
export function carryWithLook(at: { x: number; z: number }, was: RiderView, x: number, z: number, lookX: number, lookZ: number, carried: boolean): void {
  if (carried) {
    const dx = at.x - was.x
    const dz = at.z - was.z
    const ahead = dx * was.lookX + dz * was.lookZ
    const side = dz * was.lookX - dx * was.lookZ
    at.x = x + lookX * ahead - lookZ * side
    at.z = z + lookZ * ahead + lookX * side
  }
  was.x = x
  was.z = z
  was.lookX = lookX
  was.lookZ = lookZ
}

/** The view's turn rate (rad/s), eased so one frame's jolt doesn't count. */
export function easeTurn(turn: number, fromYaw: number, toYaw: number, dt: number): number {
  if (dt <= 0) return turn
  return turn + (Math.abs(wrap(toYaw - fromYaw)) / dt - turn) * Math.min(1, dt * 6)
}

/** The clock `scorpionShut`, `lungeAmount` and `lungeImpactBetween` run on: it stops at a windup the rider can't aim at. */
export function strikeClock(clock: number, dt: number, aimed: boolean, held: number): number {
  return aimed || held >= STRIKE_HOLD.maxS || !windupDue(clock, dt) ? clock + dt : clock
}

/** Whether a strike's windup starts in the strike clock's next `dt`. */
export function windupDue(clock: number, dt: number): boolean {
  return !inWindow(STRIKE_WINDOW, clock) && inWindow(STRIKE_WINDOW, clock + dt)
}

/**
 * It fights back (#1059): its tail takes hits only while it strikes, and its claws only between strikes (raised to guard
 * while it does), so the rider shoots each in its moment and never the whole of it at once. A part never shuts when it is
 * all that is left to shoot (`othersLive` false: the other group is broken; the stinger, alone in the sinkhole), or the
 * rider would have nothing to shoot half the fight.
 */
export function scorpionShut(id: string, age: number, othersLive: boolean): boolean {
  if (id === 'stinger' || !othersLive) return false
  const striking = inWindow(STRIKE_WINDOW, age)
  return id.startsWith('claw') ? striking : !striking
}

/** After dark a strike opens only the last segment of its tail, not all of it (#2952). */
export const SCORPION_NIGHT = { label: 'Snip It From the Tip!' } as const

function behindTip(wps: readonly { id: string }[], hp: ArrayLike<number>, i: number): boolean {
  if (!wps[i].id.startsWith('tail')) return false
  for (let j = i + 1; j < wps.length; j++) if (hp[j] > 0 && wps[j].id.startsWith('tail')) return true
  return false
}

/** `scorpionShut` for weak point `i` of `wps`, with `hp` the hits each has left: whether the other group is live, read off `hp`. */
export function scorpionPartShut(wps: readonly { id: string }[], hp: ArrayLike<number>, i: number, age: number, night = false): boolean {
  if (night && behindTip(wps, hp, i)) return true
  const claw = wps[i].id.startsWith('claw')
  let othersLive = false
  for (let j = 0; j < wps.length && !othersLive; j++) {
    othersLive = hp[j] > 0 && wps[j].id !== 'stinger' && wps[j].id.startsWith('claw') !== claw
  }
  return scorpionShut(wps[i].id, age, othersLive)
}

/** How bright its tail's venom lights the night sky, 0..1: half with one segment left, so a rider slow to break the last isn't left one dark picture (#3233). */
export function tailGlow(wps: readonly { id: string }[], hp: ArrayLike<number>): number {
  let left = 0
  for (let i = 0; i < wps.length; i++) if (hp[i] > 0 && wps[i].id.startsWith('tail')) left++
  return left > 1 ? 0 : left ? 0.5 : 1
}

export const VENOM_EBB_S = 7

/** The share of `tailGlow` that shows `t` s after it came up: ebbing and swelling, so a rider who never gets him to burrow isn't left under one green sky (#3300). */
export function venomEbb(t: number): number {
  return 0.5 + 0.5 * Math.cos((2 * Math.PI * t) / VENOM_EBB_S)
}

export const SCORPION_RISE = {
  /** Below its ~480-tall tail. */
  depth: 560,
  riseS: 0.9,
  sinkS: 1.5,
} as const

/** Bursting while the view is pitched down the last drop stood its claws at the top of the frame (#2176). */
export const FIRST_RISE = { slope: -0.45, maxS: 0.6 } as const

/** Its first burst waits, buried and shut, while the look is pitched (`lookSlope`) below `slope`, at most `maxS`. */
export function firstRiseHeld(age: number, slope: number): boolean {
  return age < FIRST_RISE.maxS && slope < FIRST_RISE.slope
}

export interface PerchConfig {
  slots: readonly (readonly [number, number])[]
  footprint: number
  clearance: number
}

/** For when no spot on the look is clear and seen: [ahead, side] of the rider in preference order, on either side. */
export const PERCH: PerchConfig = {
  slots: [
    [900, 420],
    [1020, 360],
    [820, 520],
    [1150, 480],
    [780, 380],
    [1000, 640],
    [1250, 380],
    [860, 760],
    [1300, 680],
    [740, 600],
  ],
  /** Body and legs; the claws and tail may reach past a tower. */
  footprint: 260,
  clearance: 45,
}

interface Circle {
  x: number
  z: number
  r: number
}

export interface Perch {
  x: number
  z: number
  slot: number
  sign: 1 | -1
}

export interface PerchInput {
  index: TrackIndex
  camera: { x: number; z: number }
  forwardX: number
  forwardZ: number
  avoid: readonly Circle[]
  /** When set, `pickPerch` prefers a slot the rider can see (the terrain between them clear) over a hidden one. `whole`: up to its raised stinger, not just its claws. */
  seen?: (x: number, z: number, whole?: boolean) => boolean
}

export function perchClear(input: PerchInput, x: number, z: number, config: PerchConfig = PERCH): boolean {
  if (input.index.near(x, z, config.clearance + config.footprint)) return false
  for (const a of input.avoid) if (Math.hypot(a.x - x, a.z - z) < a.r + config.footprint) return false
  return true
}

function slotAt(input: PerchInput, config: PerchConfig, slot: number, sign: number, out: { x: number; z: number }): void {
  const [ahead, side] = config.slots[slot]
  // Right of the heading is (−fz, fx).
  out.x = input.camera.x + input.forwardX * ahead - input.forwardZ * side * sign
  out.z = input.camera.z + input.forwardZ * ahead + input.forwardX * side * sign
}

const _at = { x: 0, z: 0 }

/** Turning less than this (the sine between the eased heading and the look) reads as straight. */
const TURNING = 0.02
/** How far ahead of the look to lay its slots, as a share of the eased heading's lag behind it (`HEADING_TAU`, 2.5 s:
 * half is the turn ~1.2 s on), and at most (radians). */
const LEAD_SHARE = 0.5
const LEAD_MAX = 0.6

/**
 * Where to lay its slots when it bursts out again in a turn (#1059: level 2's final turn): the look (`x`, `z`) turned on
 * towards where it is turning, from its eased heading (`lagX`, `lagZ`) behind it, into `out`, with `out.sign` the side
 * it turns to (1 right, −1 left; `current` while it runs straight). A perch laid ahead of the turn and on its inside
 * swings into the middle of the frame as the car comes round, where one laid on the look as it is leaves it in a second.
 */
export function leadLook(out: { x: number; z: number; sign: 1 | -1 }, lagX: number, lagZ: number, x: number, z: number, current: 1 | -1): void {
  // Right of a heading (fx, fz) is (−fz, fx).
  const right = -lagZ * x + lagX * z
  out.sign = right > TURNING ? 1 : right < -TURNING ? -1 : current
  const lead = Math.max(-LEAD_MAX, Math.min(LEAD_MAX, Math.atan2(right, lagX * x + lagZ * z) * LEAD_SHARE))
  const c = Math.cos(lead)
  const sn = Math.sin(lead)
  out.x = x * c - z * sn
  out.z = z * c + x * sn
}

/** Keeps `out`'s slot and side while clear (and seen, with `input.seen`), so it doesn't hop about; a clear slot the rider can't see only when none is seen; false (and `out` unchanged) if all are blocked. */
export function pickPerch(out: Perch, input: PerchInput, config: PerchConfig = PERCH): boolean {
  return (input.seen !== undefined && pickFrom(out, input, config, true)) || pickFrom(out, input, config, false)
}

/** Like `pickPerch`, but only a slot `input.seen` passes: false (and `out` unchanged) when none does. */
export function pickSeenPerch(out: Perch, input: PerchInput, config: PerchConfig): boolean {
  return pickFrom(out, input, config, true)
}

function pickFrom(out: Perch, input: PerchInput, config: PerchConfig, mustSee: boolean): boolean {
  const n = config.slots.length
  for (let s = 0; s < 2; s++) {
    const sign = s === 0 ? out.sign : (-out.sign as 1 | -1)
    for (let k = 0; k < n; k++) {
      const slot = s === 0 ? (out.slot + k) % n : k
      slotAt(input, config, slot, sign, _at)
      if (!perchClear(input, _at.x, _at.z, config)) continue
      if (mustSee && !input.seen!(_at.x, _at.z)) continue
      out.x = _at.x
      out.z = _at.z
      out.slot = slot
      out.sign = sign
      return true
    }
  }
  return false
}

/** Where it may stand on the rider's look in one view: `far` ahead for choice, `side` apart across it, its open parts at most `off` from it (shares of the distance); `whole`: it bursts out where all of it shows if it can; `every`: it moves to where every open part shows if it can. */
export interface StandView {
  far: number
  side: number
  off: number
  whole: boolean
  every?: boolean
}

/** Where it stands on the rider's look (#2286, #2354), `nearest` to `farthest` ahead: the near sand is all a rider low in a valley sees. */
export const STAND = {
  nearest: 400,
  farthest: 1300,
  step: 100,
  /** It keeps up with the look this closely, s: at 1 the turns from 38 s swing it out of the middle (#2354). */
  followTau: 0.25,
  /** Nearer than this in a wide view its legs fill the frame: it backs off once a spot from `far` on has been clear this long, s; some last a frame or two (#2371). */
  crowds: 700,
  backAfterS: 0.15,
  /** From this share of the ride, the last lift, it keeps out from behind the old town's jetties, `jettyMargin` off its sight line (#2973). Sooner, on the slalom, it hopped between near and far to dodge them; an upright phone does from the start (#3032). */
  jettiesFrom: 0.868,
  jettyMargin: 20,
  /** From this share, the straight home, the station stands in the middle of an upright phone: its open parts keep `stationSide` (a share of the distance) off the look (#3032). */
  stationFrom: 0.965,
  stationSide: 0.12,
  wide: { far: 800, side: 0.14, off: 0.3, whole: true },
  /** An upright phone's: any further off, the slalom's tower stands before it at 39 s (#3139). */
  narrow: { far: 600, side: 0.08, off: 0.12, whole: false, every: true },
  /** Under the sand (`PLOUGH`), only its stinger showing; a wide view leaves it room to step out from behind the old town (#2973). */
  plough: { far: 500, side: 0.08, off: 0.12, whole: false },
  ploughWide: { far: 500, side: 0.14, off: 0.3, whole: false },
} as const

export const OPEN_UP = 80

/** How high its open parts stand over sand at `ground`, its body's at `bodyGround`: the claws keep the body's level, so up a dune a crest hides them sooner (#2973). */
export function openPartY(ground: number, bodyGround: number): number {
  return Math.min(ground + OPEN_UP, bodyGround + SCORPION_BODY.claw[1])
}

/**
 * Lays `perch` so that its open parts, (`openX`, `openZ`) off its body, stand in the middle of the look: at `stand` while
 * that is clear and they are seen, else at the spot nearest to it and to `view.far` ahead; false (and both unchanged) when there is none.
 * It needs a `whole` view only to burst out: held to one, it flipped between near and far as its top left the frame (#2371).
 */
export function standOnLook(stand: Stand, perch: Perch, input: PerchInput, openX: number, openZ: number, view: StandView, dt = 0): boolean {
  const { camera, forwardX, forwardZ } = input
  const lean = openZ * forwardX - openX * forwardZ
  if (stand.on && Math.abs(stand.side + lean) <= view.off * stand.ahead && standsAt(input, stand, openX, openZ, false)) {
    const better = view.every
      ? !standsAt(input, stand, openX, openZ, true) && findSpot(stand, input, openX, openZ, lean, view, STAND.nearest, true)
      : view.whole && stand.ahead < STAND.crowds && findSpot(stand, input, openX, openZ, lean, view, view.far, false)
    stand.backS = better ? stand.backS + dt : 0
    if (stand.backS > STAND.backAfterS) take(stand)
  } else if (((view.every || (view.whole && !stand.on)) && findSpot(stand, input, openX, openZ, lean, view, STAND.nearest, true)) || findSpot(stand, input, openX, openZ, lean, view, STAND.nearest, false)) {
    take(stand)
  } else return false
  standAt(perch, stand, camera.x, camera.z, forwardX, forwardZ)
  return true
}

/** Its facing off the rider's look once it has turned across it, rad: side on, its claws reaching to the middle. */
export const ACROSS_YAW = 1.75

/**
 * Which way (1: to the right) its claws should reach when no spot will do as it faces now (#3032): the other way, if turned so it
 * would have one, else 0. In level 2's home straight the rails fill the side it comes from, and its last claw reached off the other.
 */
export function roomAcross(stand: Stand, input: PerchInput, openX: number, openZ: number, view: StandView): 1 | -1 | 0 {
  const { forwardX, forwardZ } = input
  const lean = openZ * forwardX - openX * forwardZ
  if (!findSpot(stand, input, openX + 2 * lean * forwardZ, openZ - 2 * lean * forwardX, -lean, view, STAND.nearest, false)) return 0
  return lean > 0 ? -1 : 1
}

/** Lays `perch` as far off as `stand` with its open parts mid-look, over the rails if need be: they stay put while it turns behind them. */
export function pivotOnLook(stand: Stand, perch: Perch, input: PerchInput, openX: number, openZ: number): void {
  const { camera, forwardX, forwardZ } = input
  stand.side = openX * forwardZ - openZ * forwardX
  stand.on = true
  standAt(perch, stand, camera.x, camera.z, forwardX, forwardZ)
}

const _spot = { ahead: 0, side: 0 }
const _best = { ahead: 0, side: 0 }

function take(stand: Stand): void {
  stand.ahead = _best.ahead
  stand.side = _best.side
  stand.on = true
  stand.backS = 0
}

/** Into `_best`: the clear, seen spot from `nearest` ahead on that is nearest to `stand` and to `view.far`. */
function findSpot(stand: Stand, input: PerchInput, openX: number, openZ: number, lean: number, view: StandView, nearest: number, whole: boolean): boolean {
  const from = stand.on ? stand.ahead : view.far
  let cost = Infinity
  for (_spot.ahead = nearest; _spot.ahead <= STAND.farthest; _spot.ahead += STAND.step) {
    for (let off = -3; off <= 3; off++) {
      const c = Math.abs(_spot.ahead - from) + Math.abs(_spot.ahead - view.far) / 2 + Math.abs(off) * STAND.step
      _spot.side = off * view.side * _spot.ahead - lean
      if (c >= cost || !standsAt(input, _spot, openX, openZ, whole)) continue
      cost = c
      _best.ahead = _spot.ahead
      _best.side = _spot.side
    }
  }
  return cost < Infinity
}

function standsAt(input: PerchInput, spot: { ahead: number; side: number }, openX: number, openZ: number, whole: boolean): boolean {
  standAt(_at, spot, input.camera.x, input.camera.z, input.forwardX, input.forwardZ)
  return perchClear(input, _at.x, _at.z) && (!input.seen || input.seen(_at.x + openX, _at.z + openZ, whole))
}

/** Its first slot, clear or not: where it goes while no slot has been clear yet. */
export function firstSlot(out: { x: number; z: number }, input: PerchInput, config: PerchConfig = PERCH): void {
  slotAt(input, config, 0, 1, out)
}

/** Overshoots past 1 and settles: a burst, not a lift. */
const erupt = (x: number) => {
  const t = clamp01(x)
  const c = 1.7
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2
}

export function riseOffset(age: number, sinceDefeat: number): number {
  const R = SCORPION_RISE
  const up = erupt(age / R.riseS)
  const down = sinceDefeat < 0 ? 0 : smooth(sinceDefeat / R.sinkS)
  return -R.depth * (1 - up) - R.depth * down
}

export function lungeAmount(age: number): number {
  const L = SCORPION_LUNGE
  const t = age - L.first
  if (t < 0) return 0
  const u = t % L.period
  if (u < L.windupS) return SCORPION_TAIL.windup * smooth(u / L.windupS)
  const v = u - L.windupS
  if (v < L.strikeS) return SCORPION_TAIL.windup + (1 - SCORPION_TAIL.windup) * smooth(v / L.strikeS)
  const w = v - L.strikeS
  if (w < L.holdS) return 1
  return 1 - smooth((w - L.holdS) / L.recoverS)
}

/** (prev, now] */
export function lungeImpactBetween(prev: number, now: number): boolean {
  const L = SCORPION_LUNGE
  if (now <= prev) return false
  const first = L.first + LUNGE_IMPACT_S
  if (now < first) return false
  const k = Math.floor((now - first) / L.period)
  const at = first + k * L.period
  return at > prev
}
