/**
 * Carrion (#1366, level 2): a scorpion shot on the open sand is a lure. The nearest crows (`CARRION.answer`, within
 * `reach`, not fleeing, not already down at a kill) break off their V and spiral down to a ring round the body, stand
 * there a moment, hopping, and lift off back to the height they came from, then fly on. The ring is wide enough that its
 * crows never sit in one aim-assist circle (`carrion.test.ts`).
 *
 * Every crow alive joins `FLOCK` (`joinFlock`) and posts where it is each frame (`postCrow`); one that stops posting (shot:
 * its `FlapBird` stays mounted) stops answering. A scorpion's kill calls `answerKill` with the level's ground
 * (`CARRION_GROUND`, set by `EnemySpawner`): a ring spot on the rails or inside a landmark is never landed on, the ring
 * turns to clear them, and fewer crows come down when it can't. Each crow then reads its pose from `carrionPose`. Times
 * are game seconds.
 */
import type { TrackIndex } from '@/levels/environments/shared/trackClearance'
import type { KeepOff } from '@/entities/spawning/placementBounds'
import type { HeightFunction } from '@/utils/terrainNoise'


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
  /** A ring spot keeps this far (in plan) from the rails and their supports: a sand wake's clearance. */
  trackClearance: 45,
  /** Turns of the ring tried to clear the rails, across one slot's share of the circle. */
  turns: 8,
  /** Seconds since its last post that a crow still counts as alive: a shot one stops posting. */
  postedWithin: 0.5,
} as const

const TAU = Math.PI * 2

export const CARRION_STAGE = { none: 0, spiral: 1, ground: 2, lift: 3 } as const
export type CarrionStage = (typeof CARRION_STAGE)[keyof typeof CARRION_STAGE]

/** On its way to a meal, or at it: the desert's trick (`biomes/desert/trick.ts`). */
export function atSupper(stage: CarrionStage): boolean {
  return stage === CARRION_STAGE.spiral || stage === CARRION_STAGE.ground
}

export interface Carrion {
  /** Where it is, posted each frame (`postCrow`); `posted` once it has flown in. */
  x: number
  y: number
  z: number
  posted: boolean
  /** Game time of its last post. */
  postedAt: number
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
  return { x: 0, y: 0, z: 0, posted: false, postedAt: -1, fleeing: false, at: -1, from: { x: 0, y: 0, z: 0 }, killX: 0, killZ: 0, slot: 0, groundY: 0, sweep: 0, hopOffset }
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

export function postCrow(c: Carrion, x: number, y: number, z: number, fleeing: boolean, time: number): void {
  c.x = x
  c.y = y
  c.z = z
  c.posted = true
  c.postedAt = time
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

/** What a ring spot must keep clear of: the level's rails (every route's), its landmarks, and the ground it stands on. */
export interface CarrionGround {
  tracks: readonly TrackIndex[]
  keepOff: readonly KeepOff[]
  groundAt: HeightFunction
}

/** The running level's ground, set by `EnemySpawner` while it is mounted; a kill with none draws no crows. */
export const CARRION_GROUND: { current: CarrionGround | null } = { current: null }

/** A ring spot at `angle` round (`x`, `z`) clear of every rail and outside every landmark. */
export function slotClear(x: number, z: number, angle: number, ground: CarrionGround): boolean {
  const px = x + CARRION.ring * Math.cos(angle)
  const pz = z + CARRION.ring * Math.sin(angle)
  for (const t of ground.tracks) if (t.near(px, pz, CARRION.trackClearance)) return false
  for (const k of ground.keepOff) if (Math.hypot(px - k.x, pz - k.z) < k.r) return false
  return true
}

/** The clear ones of `n` evenly spread ring spots, in order round: written by `clearSlots`. */
const SLOTS: number[] = []

/** Turns `n` evenly spread spots round the kill to clear the most of them, the least turn first; their count. */
function clearSlots(x: number, z: number, first: number, n: number, ground: CarrionGround): number {
  let best = 0
  for (let turn = 0; turn < CARRION.turns && best < n; turn++) {
    // Alternately either side of where the first crow stands: the least turn that clears the most.
    const step = Math.ceil(turn / 2) * (turn % 2 ? 1 : -1)
    const start = first + (step * TAU) / (n * CARRION.turns)
    let clear = 0
    for (let k = 0; k < n; k++) if (slotClear(x, z, start + (TAU * k) / n, ground)) clear++
    if (clear <= best) continue
    best = clear
    let m = 0
    for (let k = 0; k < n; k++) {
      const a = start + (TAU * k) / n
      if (slotClear(x, z, a, ground)) SLOTS[m++] = a
    }
  }
  return best
}

/**
 * A scorpion killed at (`x`, `z`) on `ground` gives: the nearest free crows of `flock` within `reach` answer, each
 * taking a spot on the ring in the order they stand round the kill, so no two paths cross. Spots stay evenly spread
 * (`ringSpacing` apart at least) and clear of the rails and landmarks: the ring turns to clear them, and a spot it
 * can't clear is left empty, its crow not called. Returns how many answered.
 */
export function answerKill(x: number, z: number, time: number, ground: CarrionGround, flock: readonly Carrion[] = FLOCK): number {
  const y = ground.groundAt(x, z)
  const reachSq = CARRION.reach * CARRION.reach
  let n = 0
  while (n < CARRION.answer) {
    let best: Carrion | null = null
    let bestSq = reachSq
    for (const c of flock) {
      if (!c.posted || time - c.postedAt > CARRION.postedWithin || c.fleeing || busy(c, time) || picked(c, n)) continue
      const dSq = (c.x - x) ** 2 + (c.y - y) ** 2 + (c.z - z) ** 2
      if (dSq <= bestSq) {
        best = c
        bestSq = dSq
      }
    }
    if (!best) break
    PICKED[n++] = best
  }
  if (n === 0) return 0
  // Only as many as the ring has clear spots: the nearest of them answer.
  n = clearSlots(x, z, bearing(PICKED[0], x, z), n, ground)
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
  // The spots round from the one nearest the first crow's bearing, so the k-th crow round takes the k-th spot round.
  const b0 = n > 0 ? bearing(PICKED[0], x, z) : 0
  let k0 = 0
  for (let k = 1; k < n; k++) if (Math.cos(SLOTS[k] - b0) > Math.cos(SLOTS[k0] - b0)) k0 = k
  for (let k = 0; k < n; k++) {
    const c = PICKED[k]
    c.at = time
    c.from.x = c.x
    c.from.y = c.y
    c.from.z = c.z
    c.killX = x
    c.killZ = z
    c.slot = SLOTS[(k0 + k) % n]
    c.groundY = ground.groundAt(x + CARRION.ring * Math.cos(c.slot), z + CARRION.ring * Math.sin(c.slot))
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
