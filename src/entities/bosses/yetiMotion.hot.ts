import { clamp01, inWindow, smooth, windowCycle } from './bossCycle.hot'
import type { LobFlight } from './bossProjectile.hot'
import type { Point3 } from '@/utils/vec3'
import { YETI_BODY } from './bossBodies'

/** The Yeti's motion, pure and allocation-free per frame. Local frame: +z faces the rider, +y up, +x its left. */

/** Every roar (`openS`: arms up, head back) exposes the chest (phase 1) and flares the aurora; the first once it has risen, so its raised fists are not over the frame top as it climbs into view (#1288), and after its opening throw (`opensWithThrow`). */
export const YETI_ROAR = {
  first: 1.8,
  // Open half of each cycle (was 2.2 of 7.5), so the last phase's chest is a target half of it (#937).
  openS: 3,
  period: 6,
  rampS: 0.35,
} as const

/**
 * The last phase's roar: aboard, its chest is open all the way (#2172), so between roars it throws a flurry (`YETI_FLURRY`),
 * then hauls itself up for the next roar in the rider's face (#3071).
 */
export const YETI_LAST_ROAR = { ...YETI_ROAR, openS: 2, period: 4.4 } as const

/**
 * Seconds it reels from its last broken fist before the last phase's first roar bares its chest (#2005). Roaring at
 * once, the chest was open on the hit that broke the fist and the review beat it in 11.4 s, under `bossSecondsMin` (12.0 s at 0.8); the
 * boss step already waits a second for the chest (`midSettleS`), so this keeps its fight inside 20 s. 0.7, not 1 (#2122): it
 * reels through its bound onto the train, and a second of it left 1.0 s with nothing to shoot; the chest's tenth hp makes up the time.
 * 0.3, not 0.7 (#2172): the review's frame mid-bound still had nothing to shoot, and the fight it framed whole runs ~14 s.
 */
export const YETI_REEL_S = 0.3

export const YETI_THROW = {
  windupS: 0.55,
  followS: 0.6,
  gapS: 0.7,
  flightS: 2.4,
  arc: 240,
  /** Passes the camera this far to the side (alternating) and below. */
  side: 95,
  drop: 15,
  /** Fraction of a flight it keeps going past the camera. */
  overshoot: 0.12,
  pool: 8,
} as const

export const THROW_S = YETI_THROW.windupS + YETI_THROW.followS

/**
 * Its flurry from the car between roars (#3071), in the train's units, not its ridge's: `balls` snowballs from alternate hands,
 * past either side of the rider.
 */
export const YETI_FLURRY = {
  ...YETI_THROW,
  windupS: 0.3,
  followS: 0.25,
  flightS: 2.8,
  arc: 4,
  side: 2.5,
  drop: 0,
  scale: 0.022,
  balls: 4,
} as const satisfies LobFlight & Record<string, number>

/**
 * Its second roar aboard blows up a whiteout (#3071): the valley's walls and the sky go (`veil`, #3084), it and the train stay, so the last eight seconds
 * are clear, white and clear again. It waits `afterS` into the roar, as a quick player beats it there and the whiteout hid its fall and the mittens.
 */
export const YETI_GUST = { afterS: 0.6, riseS: 0.8, holdS: 2, fadeS: 1, fogNear: 0.02, fogFar: 0.05, veil: 1 } as const

const FLURRY_THROW_S = YETI_FLURRY.windupS + YETI_FLURRY.followS

/** Seconds into its flurry at `roarT` of the last phase, or -1 outside it. */
export function flurryT(roarT: number): number {
  const u = windowCycle(YETI_LAST_ROAR, roarT) - YETI_LAST_ROAR.openS
  return u >= 0 && u < YETI_FLURRY.balls * FLURRY_THROW_S ? u : -1
}

/** Which of the flurry's throws is in hand `u` seconds into it. */
export function flurryBall(u: number): number {
  return Math.floor(u / FLURRY_THROW_S)
}

/** Seconds into the throw in hand. */
export function flurryThrowT(u: number): number {
  return u % FLURRY_THROW_S
}

/**
 * Its opening throw is a fair warning (#2261): wound up twice as long as the rest, slower and bigger, and flown down the middle
 * of the view at the rider, not past their side. It starts `readyS` into the rise.
 */
export const YETI_WARNING = {
  ...YETI_THROW,
  windupS: 1.1,
  flightS: 3,
  arc: 120,
  side: 0,
  drop: 0,
  overshoot: 0,
  scale: 1.7,
  centredBy: 0.5,
  readyS: 0.3,
} as const satisfies LobFlight & Record<string, number>

export const YETI_RISE = {
  /** More than its ~900 height: it climbs up from behind the ridge. */
  depth: 950,
  riseS: 1,
  /** Its fists take shots from here (#2321): behind the ridge till then, they are shut, so the combo clock holds. */
  openS: 0.4,
} as const

/**
 * How big it stands on its ridge and how deep in the drifts (#2005): 1.4 times its true size, so it looms over level 4's
 * valley as a boss, and `wade` (world units) deep so its resting fists stand ~350 over the snow it stands on. Deeper, a
 * crest between it and the rider hid them; shallower, its raised fists went over the top of the frame. On a ridge over
 * the valley its feet stand no higher than `underEye` under the rider's eye as it rises: feet at the eye, its raised
 * fists stood over 0.6 of the way up the frame, and at 160 under it the ridges it picked held it under 470 px tall; at 260
 * it stands ~320–540 px (the Titan and the Medusa reach 540, the full frame).
 */
export const YETI_STAND = { scale: 1.4, wade: 220, underEye: 260 } as const

/**
 * Where it makes each stand (#2414), `ahead` of the rider's seat along the rails as it leaves the last one and `across` them
 * (+ the rider's left), and the fight second it leaves for it. It holds the spot while the rider closes in: up the left
 * wall of the valley, over the rails to the right one, down onto the floes in front with a slab of ice for a shield, then
 * up the left wall again, close, once the slab is broken (or at `at`, the slab hurled by then).
 */
export const YETI_STANDS = [
  { at: 0, ahead: 1300, across: 220 },
  { at: 2.3, ahead: 1050, across: -150 },
  { at: 5.3, ahead: 1000, across: 0 },
  { at: 7.2, ahead: 900, across: 150 },
] as const

/** The stand it holds the slab at. */
export const SLAB_STAND = 2

/** Its leap from stand to stand: one bound high over the rails. */
export const YETI_LEAP = { s: 0.9, height: 170, lean: 0.3 } as const

/**
 * Its fists not broken by now, it gives them up and boards the train: past the valley's end no stand stays in view, and a
 * player at 2 hits a second still has time for its chest.
 */
export const YETI_BOARD_BY_S = 10.6

/** What a shot takes off its chest if it boarded at `boardAt` with a fist given up: a beginner at one hit a second has nine seconds aboard, and beats it in seven shots, not eleven (#3359). */
export function chestHarm(boardAt: number): number {
  return boardAt >= YETI_BOARD_BY_S ? 1.6 : 1
}

/**
 * The slab it tears off the floes: four chunks held before its fists, which are shut behind it. Broken down to `drops`
 * chunks, or held `holdS`, it hurls what is left at the rider.
 */
export const YETI_SLAB = {
  ...YETI_THROW,
  /** Hurled low and wide, so the chunks in the air don't hide it (#3301). */
  arc: 0,
  side: 190,
  drop: 110,
  pool: 4,
  /** Body-local: each chunk's middle `x` either side and `y` ± `half` up, `z` out in front; it comes up from `rise` under in `riseS`. */
  x: 125,
  y: 400,
  half: 130,
  z: 330,
  rise: 500,
  riseS: 0.25,
  /** The longest it is held, its fists shut: a beginner can't break it, and lost sight of the Yeti for 1.8 s (#3301). */
  holdS: 0.7,
  drops: 1,
} as const satisfies LobFlight & Record<string, number>

/** Chunk `i`'s place before its body, `u` seconds into the tear. */
export function slabPose<P extends Point3>(out: P, i: number, u: number): P {
  out.x = i % 2 ? YETI_SLAB.x : -YETI_SLAB.x
  out.y = YETI_SLAB.y + (i < 2 ? YETI_SLAB.half : -YETI_SLAB.half) - YETI_SLAB.rise * (1 - smooth(clamp01(u / YETI_SLAB.riseS)))
  out.z = YETI_SLAB.z
  return out
}

/**
 * Its opening throw: once risen it throws before its first roar however near that is (`timeToWindow` under `THROW_S`), and
 * the roar waits for the throw to finish (#1692). Without it the first snowball came only after the first roar, 6 s in, and
 * the fight ran over its 20 s window.
 */
export function opensWithThrow(lastPhase: boolean, throws: number, roarT: number): boolean {
  return !lastPhase && throws === 0 && roarT < YETI_ROAR.first
}

/** The roar's time, held just short of its first window while the opening throw is in hand. */
export function openingRoarT(roarT: number, openingThrow: boolean): number {
  return openingThrow ? Math.min(roarT, YETI_ROAR.first - 1e-3) : roarT
}

/** Never retracted before the last phase (its phase hides it), so the hit that breaks the last fist exposes it in the same turn. */
export function chestRetracted(lastPhase: boolean, roarT: number): boolean {
  return lastPhase && !inWindow(YETI_LAST_ROAR, roarT)
}

export function throwArmAlive(preferred: number, leftAlive: boolean, rightAlive: boolean): number {
  if (preferred === 0 ? leftAlive : rightAlive) return preferred
  if (preferred === 0 ? rightAlive : leftAlive) return 1 - preferred
  return -1
}

/** After dark the fist it throws with next is packed in snow and shut, the empty one open (#2952). */
export const YETI_NIGHT = { label: 'Hit the Hand That Threw!' } as const

/** -1 with only one fist left, so its last is never shut. */
export function packedFist(arm: number, thrown: boolean, next: number, leftAlive: boolean, rightAlive: boolean): number {
  if (!leftAlive || !rightAlive) return -1
  return arm >= 0 && !thrown ? arm : next
}

/** −1 wound up behind the head … 0 rest … +1 thrown forward. */
export function throwSwing(u: number, T: { windupS: number; followS: number } = YETI_THROW): number {
  if (u <= 0 || u >= T.windupS + T.followS) return 0
  if (u < T.windupS) return -smooth(u / (T.windupS * 0.8))
  const v = (u - T.windupS) / T.followS
  return v < 0.25 ? -1 + 2 * smooth(v / 0.25) : 1 - smooth((v - 0.25) / 0.75)
}

/** How far towards its midline it draws its last fist (`fistPose`'s `guard` at 1, #2005): out at its side, that fist stood off the edge of the rider's banked view while the other was central. */
export const YETI_LAST_FIST_IN = 0.6

/** One axis of a fist: its rest plus `sway`, towards the swing's pose, then the roar's. */
function fistAxis(axis: 0 | 1 | 2, sway: number, swing: number, roar: number): number {
  const rest = YETI_BODY.fistRest[axis] + sway
  const swung = rest + ((swing < 0 ? YETI_BODY.fistBack : YETI_BODY.fistForward)[axis] - rest) * Math.abs(swing)
  return swung + (YETI_BODY.fistRoar[axis] - swung) * roar
}

/** Root-local; `side` +1 is its left. `guard` (0–1) draws the fist in towards its midline, `YETI_LAST_FIST_IN` of the way: its last fist, held before its chest. */
export function fistPose(out: Point3, side: 1 | -1, roar: number, swing: number, age: number, guard = 0): Point3 {
  const sway = Math.sin(age * 1.4 + (side > 0 ? 0 : 1.7))
  out.x = side * fistAxis(0, sway * 12, swing, roar) * (1 - YETI_LAST_FIST_IN * guard)
  out.y = fistAxis(1, sway * 18, swing, roar)
  out.z = fistAxis(2, 0, swing, roar)
  return out
}

export function elbowPose(out: Point3, side: 1 | -1, fist: Point3): Point3 {
  out.x = (side * YETI_BODY.shoulder[0] + fist.x) / 2 + side * YETI_BODY.elbowOut
  out.y = (YETI_BODY.shoulder[1] + fist.y) / 2
  out.z = (YETI_BODY.shoulder[2] + fist.z) / 2 - YETI_BODY.elbowBack
  return out
}

/** Overshoots past the ridge line and settles: it hauls itself up. */
export function riseOffset(age: number): number {
  const t = clamp01(age / YETI_RISE.riseS)
  const c = 1.4
  const up = 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2
  return -YETI_RISE.depth * (1 - up)
}

export interface Leap {
  t: number
  lift: number
}

export function leapAt(out: Leap, u: number): Leap {
  const s = clamp01(u / YETI_LEAP.s)
  out.t = smooth(s)
  out.lift = Math.sin(s * Math.PI) * YETI_LEAP.height
  return out
}

/**
 * Whole in the frame (#2172): its crown (the tufts on its head, `crown` over its feet at scale 1) never stands over `top` of
 * the way up the frame (NDC), `tallTop` on an upright screen, whose health bar hangs lower (#2414). Where its spot would put
 * it higher, it stands smaller, no smaller than `minScale`. The cap eases over `easeS` so it doesn't ride the camera's shake.
 */
export const YETI_FRAME = { crown: 980, top: 0.7, tallTop: 0.52, minScale: 0.35, easeS: 0.05 } as const

/**
 * Its scale at a stand (into `out.scale`, from `YETI_STAND.scale` down to `YETI_FRAME.minScale`) that keeps its crown under
 * `ceil`, its feet at `y`: smaller, it stands higher in the drifts (never over the `ground`), its resting fists where they
 * stood at full size. Returns that raise.
 */
export function ridgeFit(out: { scale: number }, ceil: number, y: number, ground: number): number {
  const R = YETI_BODY.fistRest[1]
  const floor = YETI_FRAME.minScale
  const s = Math.min(YETI_STAND.scale, Math.max(floor, (ceil - y - YETI_STAND.scale * R) / (YETI_FRAME.crown - R)))
  const raise = Math.min((YETI_STAND.scale - s) * R, Math.max(0, ground - y))
  out.scale = Math.min(YETI_STAND.scale, Math.max(floor, (ceil - y - raise) / YETI_FRAME.crown))
  return raise
}

/**
 * The highest world y a point at (`x`, `z`) may stand and still project at most `top` up the frame, for a camera with
 * view matrix `view` (column-major, three's `matrixWorldInverse.elements`) and projection `proj` (`projectionMatrix.elements`).
 * Infinity when no height reaches `top` (the camera looks down past it) or the point is behind the camera.
 */
export function frameCeiling(view: ArrayLike<number>, proj: ArrayLike<number>, x: number, z: number, top: number): number {
  // Camera space is linear in the world y: yc = ay + view[5]·y, zc = az + view[6]·y; NDC y = (p5·yc + p9·zc) / -zc.
  const ay = view[1] * x + view[9] * z + view[13]
  const az = view[2] * x + view[10] * z + view[14]
  const p5 = proj[5]
  const p9t = proj[9] + top
  const k = p5 * view[5] + p9t * view[6]
  if (k <= 0) return Infinity
  const y = -(p5 * ay + p9t * az) / k
  return az + view[6] * y < 0 ? y : Infinity
}
