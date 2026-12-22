import { clamp01, inWindow, smooth, windowCycle } from './bossCycle.hot'
import type { LobFlight, Point3 } from './bossProjectile.hot'
import type { PerchConfig } from './scorpionMotion.hot'
import { YETI_BODY } from './bossBodies'
import { sightClear, type HeightFunction } from '@/utils/terrainNoise'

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
 * The last phase's roar: shut a second between roars, not three (#1288). Its fists broken, it throws nothing, so the
 * chest is the only target left, and a closed half as long as the earlier phases' left the fight's last 3.5 s with
 * nothing to shoot.
 */
export const YETI_LAST_ROAR = { ...YETI_ROAR, period: 4 } as const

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
 * Its opening throw is a fair warning (#2261): wound up twice as long as the rest, slower and bigger, and flown down the middle
 * of the view at the rider, not past their side. It starts `readyS` into the rise, and the Yeti stays on
 * its first ridge until it has thrown: a lope then put the first ball off until after the first roar, 5 s in.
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
  riseS: 1.2,
  toppleS: 1.3,
  sinkS: 0.9,
  sinkDepth: 260,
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

/** Holds a ridge until the rider is about to pass it, loses sight of it (`unseenS`) or `holdS` is up, then lopes to the next. */
export const YETI_ROAM = {
  holdS: 10,
  lopeS: 1.6,
  hops: 3,
  hopHeight: 70,
  minAhead: 520,
  maxOffAngle: 1.05,
  /** Out of the rider's frame (`holdTop`, `holdSide`) or hidden by the snow this long, it lopes to a ridge in sight (#937). 2 s until level 4's snowmen stood in lines (#1059): then its fight ran into the blind turn at track 0.63 (beaten at 58 s, shootable half of it); at 1 s it is down at 53 s, shootable 73%. */
  unseenS: 1,
  /**
   * How far up the frame from its middle (NDC, 1 is the top edge) its raised fists may stand on the ridge it picks: the
   * first of these any slot meets. Its fists, not its head (#2005): 1.4 times its size its head looms over the top, and
   * measured on its head a slot that kept it in frame put its roaring fists over the top edge as the rider closed in.
   */
  pickTops: [0.4, 0.55, 0.7],
  /** … and how far across (NDC) its spot may stand from the middle when it picks: wider, its outer fist wound up off the edge (#2005). */
  pickSide: 0.4,
  /** … and while it holds one (or as high as it picked): past it the rider closing in has its fists over the top of
   * the frame, and once it has been there `unseenS` it lopes on. */
  holdTop: 0.65,
  /** … and across: past it the rider has turned away from it (#937 held it within 0.7 rad of the look). */
  holdSide: 0.75,
  /** A ridge it picks keeps its raised fists under `holdTop` until the rider is this much nearer when one does (#1145): level 4's
   * valley rides at ~150 a second under ridges ~850 above the eye, so the nearest seen slot went over the top of the frame
   * in a second or two, and it lost the rider mid-roar. */
  closeIn: 450,
  /** … and it picks a ridge whose resting fists the rider will still see from this far on down the track, when one is (#2179):
   * through level 4's turn at 41 s a ridge in sight as it was picked went behind the valley wall a second later. */
  sightAhead: 300,
} as const

/** Its ridges, [ahead, across] of the rider: 1.25 times as far ahead and 0.8 as far across as they were before it stood 1.4 times its size (#2005), so its raised fists fit the frame and its outer fist stays off the edge. */
export const YETI_PERCH: PerchConfig = {
  slots: [
    [1440, 420],
    [1620, 370],
    [1310, 510],
    [1810, 450],
    [1220, 400],
    [1560, 610],
    [2000, 380],
    [1380, 690],
    // Down the valley floor ahead, for when the walls hide every ridge (level 4 from 40 s, #937).
    [1750, 240],
    [2000, 260],
    [2190, 260],
  ],
  footprint: 230,
  clearance: 45,
}

/**
 * Seconds a hit on its chest holds the last phase's roar open (#1145): pounded, it roars on, and the chest shuts only
 * once the rider lets up. A roar that closed on a chest with a hit point left cost a whole closed half and the next roar,
 * so the fight ran 12 s or 19.5 s on whether six hits fitted one window, and the long one rode into the valley's turn
 * with nothing to shoot.
 */
export const CHEST_HOLD_S = 0.75

/** The roar's time, held where its close starts (`rampS` before `openS`) while the chest has been hit within `CHEST_HOLD_S`. */
export function heldRoarT(lastPhase: boolean, roarT: number, sinceChestHit: number): number {
  if (!lastPhase || sinceChestHit >= CHEST_HOLD_S) return roarT
  const u = windowCycle(YETI_LAST_ROAR, roarT)
  const closing = YETI_LAST_ROAR.openS - YETI_LAST_ROAR.rampS
  return u > closing && u < YETI_LAST_ROAR.openS ? roarT - (u - closing) : roarT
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

/** −1 wound up behind the head … 0 rest … +1 thrown forward. */
export function throwSwing(u: number, T: { windupS: number; followS: number } = YETI_THROW): number {
  if (u <= 0 || u >= T.windupS + T.followS) return 0
  if (u < T.windupS) return -smooth(u / (T.windupS * 0.8))
  const v = (u - T.windupS) / T.followS
  return v < 0.25 ? -1 + 2 * smooth(v / 0.25) : 1 - smooth((v - 0.25) / 0.75)
}

/** Root-local; `side` +1 is its left. */
/** How far towards its midline it draws its last fist (`fistPose`'s `guard` at 1, #2005): out at its side, that fist stood off the edge of the rider's banked view while the other was central. */
export const YETI_LAST_FIST_IN = 0.6

/** `guard` (0–1) draws the fist in towards its midline, `YETI_LAST_FIST_IN` of the way: its last fist, held before its chest. */
export function fistPose(out: Point3, side: 1 | -1, roar: number, swing: number, age: number, guard = 0): Point3 {
  const B = YETI_BODY
  const sway = Math.sin(age * 1.4 + (side > 0 ? 0 : 1.7))
  let x = B.fistRest[0] + sway * 12
  let y = B.fistRest[1] + sway * 18
  let z = B.fistRest[2]
  const pose = swing < 0 ? B.fistBack : B.fistForward
  const k = Math.abs(swing)
  x += (pose[0] - x) * k
  y += (pose[1] - y) * k
  z += (pose[2] - z) * k
  x += (B.fistRoar[0] - x) * roar
  y += (B.fistRoar[1] - y) * roar
  z += (B.fistRoar[2] - z) * roar
  out.x = side * x * (1 - YETI_LAST_FIST_IN * guard)
  out.y = y
  out.z = z
  return out
}

export function elbowPose(out: Point3, side: 1 | -1, fist: Point3): Point3 {
  const B = YETI_BODY
  out.x = (side * B.shoulder[0] + fist.x) / 2 + side * B.elbowOut
  out.y = (B.shoulder[1] + fist.y) / 2
  out.z = (B.shoulder[2] + fist.z) / 2 - B.elbowBack
  return out
}

/** Overshoots past the ridge line and settles: it hauls itself up. */
export function riseOffset(age: number): number {
  const t = clamp01(age / YETI_RISE.riseS)
  const c = 1.4
  const up = 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2
  return -YETI_RISE.depth * (1 - up)
}

export function toppleAngle(sinceDefeat: number): number {
  if (sinceDefeat < 0) return 0
  const t = clamp01(sinceDefeat / YETI_RISE.toppleS)
  return -(Math.PI / 2) * 0.92 * t * t
}

export function toppleSink(sinceDefeat: number): number {
  return -YETI_RISE.sinkDepth * smooth((sinceDefeat - YETI_RISE.toppleS) / YETI_RISE.sinkS)
}

export interface Lope {
  t: number
  lift: number
}

export function lopeAt(out: Lope, u: number): Lope {
  const R = YETI_ROAM
  const s = clamp01(u / R.lopeS)
  out.t = smooth(s)
  out.lift = Math.abs(Math.sin(s * Math.PI * R.hops)) * R.hopHeight
  return out
}


/**
 * Whole in the frame (#2172): its crown (the tufts on its head, `crown` over its feet at scale 1) never stands over `top`
 * of the way up the frame (NDC). Measured on its raised fists alone, its head stood over the top edge for most of its
 * ridge fight, a pale cut-off face, and its bound onto the train left only its legs in view. Where its ridge or the bound
 * would put the crown higher, it stands smaller (on a ridge no smaller than `minScale`, from `YETI_STAND.scale`): deeper in
 * the drifts instead, a valley wall hid all but its head. The cap eases over `easeS` so it doesn't ride the camera's shake.
 * Where even `minScale` would cut its crown off (#2179: level 4's turn at 41 s, where only ridges ~1100 away are in sight),
 * it shrinks on, to `cutScale` at least, to keep the crown under `cutTop`; once a ridge has it under `leaveScale`, the rider
 * is closing in on it, and it lopes on.
 */
export const YETI_FRAME = { crown: 980, top: 0.72, minScale: 0.75, easeS: 0.1, cutTop: 0.95, cutScale: 0.55, leaveScale: 0.65 } as const

/**
 * Its scale on a ridge (into `out.scale`, from `YETI_STAND.scale` down to `floor`) that keeps its crown under `ceil`, its
 * feet at `y`: smaller, it stands higher in the drifts (never over the `ground`), its resting fists where they stood at full
 * size. Returns that raise.
 */
export function ridgeFit(out: { scale: number }, ceil: number, y: number, ground: number, floor: number): number {
  const R = YETI_BODY.fistRest[1]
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

/**
 * Which resting fists (at height `fistY`) the snow leaves in sight of the eye, standing at (`x`, `z`) facing it: 1 its left, 2 its right (#2192).
 * Not the line to its middle: a crest between its fists hid both from level 4's valley at 42-44 s while that line stayed clear.
 */
export function restingFistsInSight(
  ground: HeightFunction, ex: number, ey: number, ez: number, x: number, fistY: number, z: number, scale: number, guard = 0,
): number {
  const dx = ex - x
  const dz = ez - z
  const d = Math.hypot(dx, dz)
  if (d === 0) return 3
  const ahead = (YETI_BODY.fistRest[2] * scale) / d
  const across = (YETI_BODY.fistRest[0] * scale * (1 - YETI_LAST_FIST_IN * guard)) / d
  const fx = x + dx * ahead
  const fz = z + dz * ahead
  return (sightClear(ground, ex, ey, ez, fx + dz * across, fistY, fz - dx * across) ? 1 : 0)
    | (sightClear(ground, ex, ey, ez, fx - dz * across, fistY, fz + dx * across) ? 2 : 0)
}
