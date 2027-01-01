import type { Vector3 } from 'three'
import type { ArcTable } from '@/track/arcLength'
import { indexAtT, tAtDistance } from '@/track/arcLength.hot'
import type { HeightFunction } from '@/utils/terrainNoise'
import { clamp01, smooth } from './bossCycle.hot'
import { fallDrop, frameAnchor, type FrameRule, type FlatDir } from './bossAim.hot'

/**
 * The Kite Fortress's motion (Sky Harbour's finale, #1755; the Storm Roc's before it, #1174, whose `ROC_` names it keeps),
 * pure and on game time so a test can sample it. Local frame: +z faces the rider, +y up. Distances are world units, angles
 * radians. It flies as a kite does (#2361): it hangs on the wind, a gust throws it wide, it swoops back low across the rails, and
 * its lanterns gone it climbs, stalls and hangs belly-on.
 */
export const ROC = {
  /** How far ahead it rises: its whole silhouette stands in the view with sky round it (#2081). */
  ahead: 800,
  /** Never lower than this over the floor under it (the cloud sea, or the harbour's turf). */
  minClearance: 160,
  maxLookSlope: 0.4,
  /** Its course eases onto each move's over this, seconds, so a move may start from anywhere. */
  courseTau: 0.28,
  headingTau: 0.25,
  /** It rises up through the hole in the cloud sea (#1400): from `riseDepth` under its place over `riseSeconds`, wings held high. */
  riseDepth: 1000,
  riseSeconds: 1,
  /** Its first lantern is lit once it is up in the view. */
  shutS: 0.5,
} as const

/** Shakes of its sails in one gust, and how hard each one shakes them (`RocPose.flap`). */
export const BEAT_STROKES = 4
export const BEAT_SWING = 0.75

/**
 * A move's course: keys of `[seconds, x, y, ahead, roll, yaw, pitch]`. `x` and `y` are where the weak point it shows stands on
 * the screen (-1 to 1 each way), so an upright phone sees the same moves as a desktop; `ahead` its distance.
 */
export type CourseKey = readonly [t: number, x: number, y: number, ahead: number, roll: number, yaw: number, pitch: number]

/** Up out of the clouds, hanging on the wind and drifting across it, its first lantern lit. */
export const HANG: readonly CourseKey[] = [
  [0, 0.1, 0.13, ROC.ahead, 0.15, 0.25, 0],
  [3.4, -0.3, 0.3, 950, -0.3, -0.3, 0.1],
]
/** Thrown wide and away by a gust, its sails shuddering and its lanterns shut (unless `missed`): whole in the view, even an upright phone's. */
export const GUST: readonly CourseKey[] = [[0, 0.4, 0.35, 1500, -0.9, -0.5, 0.2], [0.75, 0.4, 0.3, 1400, -0.9, -0.5, 0.2]]
/** Back in low across the rails from where the gust threw it, near enough to fill the view, a lantern lit. */
export const SWOOP: readonly CourseKey[] = [
  [0, 0.35, 0.05, 900, 0.35, 0.4, 0.3],
  [0.9, 0, 0.05, 690, 0.4, 0.3, 0.15],
  [2, -0.35, 0.05, 700, 0.2, -0.1, 0],
  [3.2, -0.4, 0.05, 760, 0.1, -0.2, -0.1],
]
/**
 * A carry (`ROC_CARRY`): the climb with a rock torn off the islands, the stall, the hang belly-on with
 * its flank turned to the rider (#2735), then up again to let it go.
 * Its height is held past the drop, as the course lags its keys (`courseTau`) and the rock needs ~0.9 s to be shot in.
 */
export const CARRY: readonly CourseKey[] = [
  [0, 0, 0.3, 1600, 0.1, 0, -0.5],
  [1, 0, 0.45, 1300, -0.1, 0, -0.9],
  [2.4, 0.12, 0.12, 760, 0.3, 0.75, -0.65],
  [3.2, -0.12, 0.15, 740, -0.3, 0.6, -0.65],
  [4, 0, 0.58, 920, 0, 0, -0.65],
  [4.6, 0, 0.58, 920, 0, 0, -0.6],
  [6, 0, 0.1, 1000, 0, 0, 0],
]
/** Seconds into its fight from which it presses the car (`PRESS`, #3054): just after the default player has beaten it. */
export const PRESS_AT_S = 11.5
/** Lanterns that held out this long, seconds into its fight, have it press from its first carry on (#3275): the default player has them in ~5.5 s. */
export const PRESS_LATE_S = 7
/** A carry once it presses: near enough to fill an upright phone, then far, tipped less than in `CARRY` so the rock it lets go hangs clear of its core. */
export const PRESS: readonly CourseKey[] = [
  [0, 0.1, 0.1, 340, 0.4, 0.4, -0.3],
  [1.8, -0.1, 0.1, 300, -0.4, -0.4, -0.3],
  [3.7, 0.1, 0.1, 290, 0.4, 0.4, -0.3],
  [4, 0, 0.58, 1100, 0, 0, -0.3],
  [5.2, 0, 0.58, 1100, 0, 0, -0.3],
  [6, 0, 0.1, 1000, 0, 0, 0],
]

const lastT = (keys: readonly CourseKey[]) => keys[keys.length - 1][0]

export interface Manoeuvre {
  move: 'hang' | 'gust' | 'swoop' | 'carry'
  /** Seconds into the move. */
  u: number
  /** Which way the last gust threw it: 1 right, -1 left; the move's course is mirrored by it. */
  dir: 1 | -1
  /** The lantern it shows, by the side of its wing: 1 `wing-gem-r`, -1 `wing-gem-l`. */
  lantern: 1 | -1
  /** Its lit lantern outlasted the move before this gust: it stays lit through it (#3275). */
  missed: boolean
}

/** The gusts come at the end of a move even with its lantern whole, so a slow player sees every move and both lanterns. */
export function flyManoeuvre(m: Manoeuvre, dt: number, rightUp: boolean, leftUp: boolean): void {
  m.u += dt
  if (m.move === 'carry') return
  const broken = !(m.lantern > 0 ? rightUp : leftUp)
  if (!rightUp && !leftUp) {
    m.move = 'carry'
    m.u = 0
  } else if (m.move === 'gust') {
    if (broken) m.missed = false
    if (m.u < lastT(GUST)) return
    m.move = 'swoop'
    m.u = 0
    if (m.lantern > 0 ? leftUp : rightUp) m.lantern = -m.lantern as 1 | -1
  } else if (broken || m.u >= lastT(m.move === 'hang' ? HANG : SWOOP)) {
    m.move = 'gust'
    m.u = 0
    m.dir = -m.dir as 1 | -1
    m.missed = !broken
  }
}

/** Seconds it has pressed the car for, negative until it does. */
export function pressSeconds(m: Manoeuvre, age: number): number {
  return m.move === 'carry' && age - m.u >= PRESS_LATE_S ? m.u : age - PRESS_AT_S
}

export function lanternsShut(m: Manoeuvre, age: number): boolean {
  return (m.move === 'gust' && !m.missed) || age < ROC.shutS
}

/** Its place in the view and its lean, eased from move to move; `gem` is how far out along its wing the point it shows hangs. */
export interface Course {
  x: number
  y: number
  ahead: number
  roll: number
  yaw: number
  pitch: number
  gem: number
}

/** `age`: seconds into its fight; `wingGem`: how far out its lanterns hang; `snap` sets the course outright. */
export function followCourse(c: Course, m: Manoeuvre, age: number, wingGem: number, dt: number, snap: boolean): void {
  const keys = m.move === 'hang' ? HANG : m.move === 'gust' ? GUST : m.move === 'swoop' ? SWOOP : pressSeconds(m, age) < 0 ? CARRY : PRESS
  const u = m.move === 'carry' ? Math.max(0, carrySeconds(m.u)) : m.u
  let i = 0
  while (i < keys.length - 2 && keys[i + 1][0] <= u) i++
  const a = keys[i]
  const b = keys[i + 1]
  const s = clamp01((u - a[0]) / (b[0] - a[0]))
  const k = snap ? 1 : 1 - Math.exp(-dt / ROC.courseTau)
  const d = m.dir
  c.x += ((a[1] + (b[1] - a[1]) * s) * d - c.x) * k
  c.y += (a[2] + (b[2] - a[2]) * s - c.y) * k
  c.ahead += (a[3] + (b[3] - a[3]) * s - c.ahead) * k
  c.roll += ((a[4] + (b[4] - a[4]) * s) * d - c.roll) * k
  c.yaw += ((a[5] + (b[5] - a[5]) * s) * d - c.yaw) * k
  c.pitch += (a[6] + (b[6] - a[6]) * s - c.pitch) * k
  c.gem += ((m.move === 'hang' || m.move === 'swoop' ? wingGem * m.lantern : 0) - c.gem) * k
}

/** Its ball lightning, from its core while its sails hold steady and three at once as its lanterns shut, passing the camera `side` to one side (alternating) and `drop` below. */
export const ROC_THROW = { every: 2.4, flightS: 2.2, side: 90, drop: 20, wobble: 26, overshoot: 0.12, pool: 6 } as const

/** Its defeat: struck by its own thunder, its wing sails fold shut (`fold` radians over `foldS`) and it tumbles off to
 * the right (`aside` units a second), whole in the view, down through the hole the cloud sea springs open (#2947). */
export const ROC_FALL = { gravity: 330, tumble: 1.6, pitch: 1.1, exitSeconds: 3.5, aside: 130, fold: 1.3, foldS: 0.9 } as const

export interface RocPose {
  /** Added to its anchor's height (the bob and the rise). */
  dy: number
  pitch: number
  roll: number
  yaw: number
  /** Each wing sail's shudder: its pitch about its middle spar, in units of the component's `SAIL_SHUDDER`. */
  flap: number
  /** Each wing sail's fold back about its hinge, radians: 0 while it fights, folding shut as it falls. */
  fold: number
  /** How far it has fallen since its defeat. */
  drop: number
}

/** Each wing sail's shudder `age` s into its fight: `BEAT_STROKES` shakes in a gust, a slow sway while it holds steady. */
export function wingFlap(age: number, m: Manoeuvre): number {
  if (m.move === 'gust') return BEAT_SWING * Math.sin((m.u / lastT(GUST)) * BEAT_STROKES * Math.PI * 2)
  return 0.14 + 0.08 * Math.sin(age * 1.3)
}

/** Extra height while it rises out of the clouds: `-riseDepth` at 0 s, eased to 0 by `riseSeconds`. */
export function riseHeight(age: number): number {
  return -ROC.riseDepth * (1 - smooth(clamp01(age / ROC.riseSeconds)))
}

/**
 * Its pose `age` s into its fight on its course: a bob, its lean, its sails straining in the rise and shuddering in a gust;
 * `sinceDefeat` ≥ 0 its tumble and fall, its wing sails folding shut.
 */
export function rocPose(out: RocPose, age: number, c: Course, m: Manoeuvre, sinceDefeat: number): RocPose {
  const rising = 1 - smooth(clamp01(age / ROC.riseSeconds))
  out.dy = Math.sin(age * 1.4) * 14 + riseHeight(age)
  out.pitch = c.pitch - 0.35 * rising
  out.roll = c.roll
  out.yaw = c.yaw
  out.flap = wingFlap(age, m) + 0.6 * rising
  out.fold = 0
  out.drop = 0
  if (sinceDefeat >= 0) {
    out.pitch += ROC_FALL.pitch * clamp01(sinceDefeat / 0.8)
    out.roll += ROC_FALL.tumble * sinceDefeat
    out.flap = 0.9 * Math.sin(sinceDefeat * 9) * Math.max(0, 1 - sinceDefeat / 1.5)
    out.fold = ROC_FALL.fold * smooth(clamp01(sinceDefeat / ROC_FALL.foldS))
    out.drop = fallDrop(sinceDefeat, ROC_FALL.gravity)
  }
  return out
}

const _rule: FrameRule = { above: 0, minClearance: ROC.minClearance, maxLookSlope: ROC.maxLookSlope }

/**
 * Where its course puts it, ahead of the camera on the rider's heading `h`, so the weak point it shows stands at the course's
 * place in the view. `halfW` / `halfH` are the view's half extents at distance 1; `slope` the camera's pitch as rise over
 * run (`lookSlope()`), 0 for a level look; the framing is `frameAnchor`'s.
 */
export function rocAnchor(out: Vector3, cam: Vector3, h: FlatDir, c: Course, halfW: number, halfH: number, ground: HeightFunction, slope = 0): Vector3 {
  _rule.above = c.y * c.ahead * halfH - c.gem * Math.sin(c.roll)
  return frameAnchor(out, cam, h, c.ahead, c.x * c.ahead * halfW - c.gem * Math.cos(c.roll) * Math.cos(c.yaw), _rule, ground, slope)
}

/**
 * Its carries (#1402): once both storm lanterns are broken every `period` s from `lead` after the wings fall it climbs
 * (`CARRY`) and tears a rock off the islands below (`grabS`: the island itself, flown up into its claws by
 * `islandGrabAt` (#1531), or past the last island a rock rising `rise` into its claws from under it), hangs over the track
 * ahead with it (`holdS`), and drops it onto the rails: shootable as it falls (`gravity`), it smashes the track if it lands.
 * `talon` is where the rock's turf hangs in its claws, in its local frame, the rock `rockRadius` across; it lands on the
 * track no further than `reach` along it ahead.
 */
export const ROC_CARRY = {
  lead: 0.4, grabS: 1, holdS: 3.5, period: 6, rise: 420,
  talon: [0, -262, 0], rockRadius: 90, gravity: 260, reach: 1600, spanLead: 150,
} as const

/**
 * A carried island `k` (0 → 1) through its grab (#1531): torn from its place (`isle`, its turf's middle) and flown up into
 * the claws at `talon`, easing off and in. `out` may be `talon`.
 */
export function islandGrabAt(out: Vector3, isle: { x: number; top: number; z: number }, talon: Vector3, k: number): Vector3 {
  const e = smooth(k)
  return out.set(isle.x + (talon.x - isle.x) * e, isle.top + (talon.y - isle.top) * e, isle.z + (talon.z - isle.z) * e)
}

/** How high a dropped rock's centre sits above the rail it lands on. */
export const ROCK_KEEL = 0.9 * ROC_CARRY.rockRadius

export interface CarryState {
  /** None yet (its wings' phase, or before the first), grabbing a rock, holding it (both with its chest open), or after the drop (open again once the rock is down, `chestOpen`). */
  stage: 'none' | 'grab' | 'hold' | 'after'
  /** 0 → 1 through its stage. */
  k: number
  /** Which carry, from 0. */
  n: number
}

/** Which carry it is in `sinceWings` s after both storm lanterns broke, from 0; negative before the first. */
function carryIndex(sinceWings: number): number {
  return Math.floor((sinceWings - ROC_CARRY.lead) / ROC_CARRY.period)
}

/** Seconds into that carry; negative before the first. */
function carrySeconds(sinceWings: number): number {
  const u = sinceWings - ROC_CARRY.lead
  return u < 0 ? u : u - carryIndex(sinceWings) * ROC_CARRY.period
}

/** Its carry `sinceWings` s after both storm lanterns broke (negative before). */
export function carryAt(out: CarryState, sinceWings: number): CarryState {
  const c = carrySeconds(sinceWings)
  out.stage = 'none'
  out.k = 0
  out.n = 0
  if (c < 0) return out
  out.n = carryIndex(sinceWings)
  if (c < ROC_CARRY.grabS) {
    out.stage = 'grab'
    out.k = c / ROC_CARRY.grabS
  } else if (c < ROC_CARRY.grabS + ROC_CARRY.holdS) {
    out.stage = 'hold'
    out.k = (c - ROC_CARRY.grabS) / ROC_CARRY.holdS
  } else {
    out.stage = 'after'
    out.k = (c - ROC_CARRY.grabS - ROC_CARRY.holdS) / (ROC_CARRY.period - ROC_CARRY.grabS - ROC_CARRY.holdS)
  }
  return out
}

/**
 * Its carry after dark (#2952): its lightning holds the rock `front` before its core, on the rider's line to it, and the
 * core is shut behind it until `hits` shots have broken the rock or it presses the car (`nightHold`).
 * By day it hangs in its claws, the core open over it.
 */
export const ROC_NIGHT = { label: 'Break the Rock!', front: 190, hits: 3 } as const

/** By night once it presses the car (#3073) the rock hangs `over` radii above its open core: under it, the hull tipped at the rider hides it. */
const NIGHT_PRESS = { swingS: 0.6, nearSize: 0.45, near: 350, far: 700, over: 1.4, clear: 60 } as const

export interface NightHold {
  radius: number
  /** Its middle, `front` before the core towards the rider and `over` above it. */
  front: number
  over: number
}

/** How the lightning holds the rock `pressS` s (`pressSeconds`) into its press, the core `distance` from the rider. */
export function nightHold(out: NightHold, pressS: number, distance: number): void {
  const k = smooth(clamp01(pressS / NIGHT_PRESS.swingS))
  const close = 1 - smooth(clamp01((distance - NIGHT_PRESS.near) / (NIGHT_PRESS.far - NIGHT_PRESS.near)))
  out.radius = ROC_CARRY.rockRadius * (1 - (1 - NIGHT_PRESS.nearSize) * close * k)
  out.front = ROC_NIGHT.front + (NIGHT_PRESS.clear + out.radius - ROC_NIGHT.front) * k
  out.over = NIGHT_PRESS.over * out.radius * k
}

/** The held rock's glow, 0 to 1, by its distance from the rider: near the car a full one drowns its facets. */
export function rockGlow(distance: number): number {
  return 0.08 + 0.92 * smooth(clamp01((distance - 250) / 250))
}

/**
 * Its core is shut only while the rock it let go is out (`rockOut`: held or falling), so a rock shot at once leaves no gap
 * (#2177), and not even then once it presses the car (`pressSeconds`); before then by `night` while it holds one too (`ROC_NIGHT`).
 */
export function chestOpen(c: CarryState, rockOut: boolean, night = false, pressing = false): boolean {
  return c.stage === 'grab' || (c.stage === 'hold' && (!(night && rockOut) || pressing)) || (c.stage === 'after' && (!rockOut || pressing))
}

/** From `fromS` into the fight a shot takes `harm` off it: only a rider slower than two hits a second is still fighting then (#3359). */
export const ROC_TIRES = { fromS: 13.5, harm: 2 } as const

/** What a shot takes off it `age` s into the fight. */
export function rocHarm(age: number): number {
  return age < ROC_TIRES.fromS ? 1 : ROC_TIRES.harm
}

/** The shortest fall, and the longest: one rock serves the carry, so a drop must land before the next grab starts. */
export const ROCK_FALL_MIN_S = 0.4
export const ROCK_FALL_MAX_S = ROC_CARRY.period - ROC_CARRY.grabS - ROC_CARRY.holdS - 0.05

/** Seconds a dropped rock falls `height` under `ROC_CARRY.gravity`, within `ROCK_FALL_MIN_S`..`ROCK_FALL_MAX_S`. */
export function rockFallSeconds(height: number): number {
  return Math.min(ROCK_FALL_MAX_S, Math.max(ROCK_FALL_MIN_S, Math.sqrt((2 * Math.max(height, 0)) / ROC_CARRY.gravity)))
}

/** A dropped rock `s` of its fall from `from` onto `to` (1 on it): drifting across at a steady rate, falling ever faster. */
export function rockAt(out: Vector3, from: Vector3, to: Vector3, s: number): Vector3 {
  return out.set(from.x + (to.x - from.x) * s, from.y + (to.y - from.y) * s * s, from.z + (to.z - from.z) * s)
}

/**
 * Where a rock dropped over (`x`, `z`) lands: the track sample nearest it across the ground, searched from sample `from`
 * (the car's) to `ROC_CARRY.reach` along the ride ahead, so it lands on the rails in front of the car, never on another
 * stretch of the loop under it.
 */
export function landingIndex(table: ArcTable, from: number, x: number, z: number): number {
  const n = table.count - 1
  const step = table.length / n
  const span = Math.min(n, Math.ceil(ROC_CARRY.reach / step))
  let best = from
  let bestD = Infinity
  for (let j = 0; j <= span; j++) {
    const i = (from + j) % n
    const d = (table.x[i] - x) ** 2 + (table.z[i] - z) ** 2
    if (d < bestD) {
      bestD = d
      best = i
    }
  }
  return best
}

/**
 * Where a rock aimed at the track's breakable spans lands (#1498): the middle of the first whole span (in ride order) that
 * starts at least `ROC_CARRY.spanLead` ahead of sample `from` and ends within `ROC_CARRY.reach` of it, so it breaks before
 * the car gets there; -1 when there is none (it falls on the rails nearest it, `landingIndex`).
 */
export function spanLandingIndex(table: ArcTable, from: number, spans: readonly { from: number; to: number; broken: boolean }[]): number {
  const here = table.s[from]
  for (const span of spans) {
    if (span.broken) continue
    const start = span.from * table.length - here
    const end = span.to * table.length - here
    if (start >= ROC_CARRY.spanLead && end <= ROC_CARRY.reach) return indexAtT(table, tAtDistance(table, ((span.from + span.to) / 2) * table.length))
  }
  return -1
}

/** A ball lightning's place `s` of its flight from `from` to `to` (1 at `to`, past it after): straight, wobbling as it goes. */
export function boltAt(out: Vector3, from: Vector3, to: Vector3, s: number, seed: number): Vector3 {
  const w = ROC_THROW.wobble * Math.sin(s * Math.PI)
  out.set(
    from.x + (to.x - from.x) * s + w * Math.sin(s * 11 + seed),
    from.y + (to.y - from.y) * s + w * Math.cos(s * 13 + seed * 2),
    from.z + (to.z - from.z) * s,
  )
  return out
}

/** Whether a bolt went past the camera between flight fractions `prevS` and `s`. */
export function passedCamera(prevS: number, s: number): boolean {
  return prevS < 1 && s >= 1
}

/** Its own bursts on defeat, through the effects pool: the thunderclap off its body and the cloud it falls through. */
export const ROC_DEFEAT_BURSTS = 2
