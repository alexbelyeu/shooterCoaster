/**
 * Carrion (#1366, level 2): a scorpion shot on the open sand is a lure. The nearest crows (`CARRION.answer`, within
 * `reach`, not fleeing, not already down at a kill) break off their V and spiral down to a ring round the body, stand
 * there a moment, hopping, and lift off back to the height they came from, then fly on. The ring is wide enough that its
 * crows never sit in one aim-assist circle (`carrion.test.ts`).
 *
 * Every crow alive joins `FLOCK` (`joinFlock`) and posts where it is each frame (`postCrow`); a scorpion's kill calls
 * `answerKill`; each crow then reads its pose from `carrionPose`. Times are game seconds.
 */

export const CARRION = {
  /** Crows that answer one kill. */
  answer: 4,
  /** How far from the kill (units) a crow answers from. */
  reach: 1100,
  /** The landing ring's radius round the body. */
  ring: 100,
  /** The spiral down; at least this many radians round the kill on the way. */
  spiralSeconds: 2.6,
  minSweep: Math.PI,
  /** On the ground: time there, a hop's height and period, and the share of each period off the ground. */
  groundSeconds: 2.2,
  hop: 7,
  hopPeriod: 0.75,
  hopShare: 0.35,
  /** The lift-off, back up to the height it answered from, opening the ring by this share of its radius. */
  liftSeconds: 1.4,
  liftWiden: 1.5,
  /** Its origin above the ground standing: its feet, ~2 model units under it at the crow's scale of 8. */
  perch: 16,
} as const

const TAU = Math.PI * 2

export const CARRION_STAGE = { none: 0, spiral: 1, ground: 2, lift: 3 } as const
export type CarrionStage = (typeof CARRION_STAGE)[keyof typeof CARRION_STAGE]

export interface Carrion {
  /** Where it is, posted each frame (`postCrow`); `posted` once it has flown in. */
  x: number
  y: number
  z: number
  posted: boolean
  /** Climbing out of the frame (its slip away): it no longer answers. */
  fleeing: boolean
  /** Game time it answered a kill, -1 none. */
  at: number
  from: { x: number; y: number; z: number }
  killX: number
  killZ: number
  /** Its spot on the ring: the angle round the kill and the ground's height there. */
  slot: number
  groundY: number
  /** Radians it sweeps round the kill on its spiral down. */
  sweep: number
  /** Its hops' offset in their period, so a ring doesn't hop as one. */
  hopOffset: number
}

export interface CarrionPose {
  x: number
  y: number
  z: number
  /** The way it faces, as `atan2(dz, dx)`. */
  heading: number
}

/** A crow's carrion state, once as it mounts. */
export function createCarrion(hopOffset: number): Carrion {
  // eslint-disable-next-line sc/no-hot-path-alloc -- cold: once per crow, as it mounts
  return { x: 0, y: 0, z: 0, posted: false, fleeing: false, at: -1, from: { x: 0, y: 0, z: 0 }, killX: 0, killZ: 0, slot: 0, groundY: 0, sweep: 0, hopOffset }
}

/** Every crow alive on the level. */
export const FLOCK: Carrion[] = []

export function joinFlock(c: Carrion): void {
  FLOCK.push(c)
}

export function leaveFlock(c: Carrion): void {
  const i = FLOCK.indexOf(c)
  if (i >= 0) FLOCK.splice(i, 1)
}

export function postCrow(c: Carrion, x: number, y: number, z: number, fleeing: boolean): void {
  c.x = x
  c.y = y
  c.z = z
  c.posted = true
  c.fleeing = fleeing
}

const CARRION_SECONDS = CARRION.spiralSeconds + CARRION.groundSeconds + CARRION.liftSeconds

/** Down at a kill (or on its way to one, or lifting off) at `time`. */
export function busy(c: Carrion, time: number): boolean {
  return c.at >= 0 && time - c.at < CARRION_SECONDS
}

/** The crows that answer a kill, nearest first, then in order round the kill. */
const PICKED: Carrion[] = []

/** Already among the first `n` picked: entries past `n` are an earlier kill's. */
function picked(c: Carrion, n: number): boolean {
  for (let i = 0; i < n; i++) if (PICKED[i] === c) return true
  return false
}

const bearing = (c: Carrion, x: number, z: number) => Math.atan2(c.z - z, c.x - x)

/**
 * A scorpion killed at (`x`, `z`) on ground `groundAt` gives: the nearest free crows of `flock` within `reach` answer,
 * each taking a spot on the ring in the order they stand round the kill, so no two paths cross. Returns how many answered.
 */
export function answerKill(x: number, z: number, time: number, groundAt: (x: number, z: number) => number, flock: readonly Carrion[] = FLOCK): number {
  const y = groundAt(x, z)
  const reachSq = CARRION.reach * CARRION.reach
  let n = 0
  while (n < CARRION.answer) {
    let best: Carrion | null = null
    let bestSq = reachSq
    for (const c of flock) {
      if (!c.posted || c.fleeing || busy(c, time) || picked(c, n)) continue
      const dSq = (c.x - x) ** 2 + (c.y - y) ** 2 + (c.z - z) ** 2
      if (dSq <= bestSq) {
        best = c
        bestSq = dSq
      }
    }
    if (!best) break
    PICKED[n++] = best
  }
  // Round the kill by bearing (insertion sort: four at most).
  for (let i = 1; i < n; i++) {
    const c = PICKED[i]
    const b = bearing(c, x, z)
    let j = i - 1
    while (j >= 0 && bearing(PICKED[j], x, z) > b) {
      PICKED[j + 1] = PICKED[j]
      j--
    }
    PICKED[j + 1] = c
  }
  const first = n > 0 ? bearing(PICKED[0], x, z) : 0
  for (let k = 0; k < n; k++) {
    const c = PICKED[k]
    c.at = time
    c.from.x = c.x
    c.from.y = c.y
    c.from.z = c.z
    c.killX = x
    c.killZ = z
    c.slot = first + (TAU * k) / n
    c.groundY = groundAt(x + CARRION.ring * Math.cos(c.slot), z + CARRION.ring * Math.sin(c.slot))
    // Anticlockwise from where it is to its slot, at least `minSweep` round.
    const off = ((c.slot - bearing(c, x, z)) % TAU + TAU) % TAU
    c.sweep = off + CARRION.minSweep
  }
  return n
}

const smooth = (u: number) => u * u * (3 - 2 * u)

/** Space between neighbours on the ring. */
export function ringSpacing(answer: number = CARRION.answer, ring: number = CARRION.ring): number {
  return 2 * ring * Math.sin(Math.PI / answer)
}

/**
 * Where a crow down at a kill is at `time`, into `out`, and the stage it is in; `none` (out untouched) when it isn't.
 * Spiral: its distance from the kill closes fast at first, its turn round it quickens as it nears, and it sinks to its
 * perch. Ground: on its spot facing the body, hopping. Lift: it climbs back out, the ring opening under it.
 */
export function carrionPose(c: Carrion, time: number, out: CarrionPose): CarrionStage {
  if (!busy(c, time)) return CARRION_STAGE.none
  const t = time - c.at
  const { ring, perch } = CARRION
  const perchY = c.groundY + perch
  if (t < CARRION.spiralSeconds) {
    const u = t / CARRION.spiralSeconds
    const r0 = Math.hypot(c.from.x - c.killX, c.from.z - c.killZ)
    const theta0 = Math.atan2(c.from.z - c.killZ, c.from.x - c.killX)
    const r = ring + (r0 - ring) * (1 - u) * (1 - u)
    const theta = theta0 + c.sweep * u * u
    out.x = c.killX + r * Math.cos(theta)
    out.z = c.killZ + r * Math.sin(theta)
    out.y = c.from.y + (perchY - c.from.y) * smooth(u)
    // Along its path: d/du of the point above.
    const dr = -2 * (r0 - ring) * (1 - u)
    const dTheta = 2 * c.sweep * u
    out.heading = Math.atan2(dr * Math.sin(theta) + r * Math.cos(theta) * dTheta, dr * Math.cos(theta) - r * Math.sin(theta) * dTheta)
    return CARRION_STAGE.spiral
  }
  const g = t - CARRION.spiralSeconds
  if (g < CARRION.groundSeconds) {
    out.x = c.killX + ring * Math.cos(c.slot)
    out.z = c.killZ + ring * Math.sin(c.slot)
    const h = ((g / CARRION.hopPeriod + c.hopOffset) % 1) / CARRION.hopShare
    out.y = perchY + (h < 1 ? CARRION.hop * Math.sin(Math.PI * h) : 0)
    out.heading = c.slot + Math.PI
    return CARRION_STAGE.ground
  }
  const v = (g - CARRION.groundSeconds) / CARRION.liftSeconds
  const r = ring * (1 + CARRION.liftWiden * v)
  const theta = c.slot + 0.5 * v
  out.x = c.killX + r * Math.cos(theta)
  out.z = c.killZ + r * Math.sin(theta)
  out.y = perchY + (c.from.y - perchY) * v * v
  // Out and round: its heading turns from the ring's tangent outward.
  out.heading = theta + Math.PI / 2 - 0.6 * v
  return CARRION_STAGE.lift
}
