/**
 * Throws allies (#1609, level 4): a brute picks up a snowman and hurls it at the car. A brute the rider has in sight, far
 * enough off to give the throw time (`BRUTE_THROW.near`–`far`), calls the nearest free snowman within `reach`: it hops
 * into the brute's hands (`fetch`), is lifted overhead (`lift`, the wind-up the rider reads), then flies on a lob that
 * ends just beside and below the camera where the car is when it lands (`flight`). Shot in flight it is `SNOWBALLED`
 * (`scoring.ts`); unshot, it splats at that edge of the view and the combo breaks. The brute shot before the release drops
 * it (`drop`): it lands at the brute's feet and walks on, a snowman like any other.
 *
 * One throw at a time on the level (`THROWING`, from the call to the end of the flight), and each brute releases once.
 * Every snowman alive joins `AMMO` (`joinAmmo`) and posts where it is each frame while it walks (`postAmmo`); one that
 * stops posting (shot, sunk) is never picked. Times are game seconds.
 */
import { clamp01, smooth } from '@/entities/bosses/bossCycle.hot'
import { aimPoint, lobAt, lobSpent, passedCamera, type LobFlight } from '@/entities/bosses/bossProjectile.hot'
import type { Point3 } from '@/utils/vec3'
import { copyPoint } from '@/utils/vec3.hot'

export const BRUTE_THROW = {
  /** Farthest a snowman can stand from the brute (on the ground) and be picked. */
  reach: 520,
  /** The rider's distance from the brute that starts a throw: under `near` there is no time left for one. */
  near: 750,
  far: 1900,
  /** Cosine of the rider's look the brute must be within. */
  seenCos: 0.6,
  /** The snowman's hop into the brute's hands, and how high it arcs. */
  fetchSeconds: 0.5,
  fetchArc: 70,
  /** The wind-up: held from `holdFrom` over the brute's centre up to `holdUp`. */
  windUpSeconds: 0.8,
  holdFrom: 80,
  holdUp: 170,
  /** The lob to the car, as a boss's projectiles fly: one in the air at a time. */
  lob: { flightS: 1.4, arc: 140, side: 40, drop: 18, overshoot: 0.25, pool: 1 } satisfies LobFlight,
  /** Dropped by a shot brute: its fall to the snow. */
  dropSeconds: 0.45,
  /** A snowman not posted this recently is gone (shot, sunk) and never picked. */
  fresh: 0.25,
} as const

export const AMMO_STAGE = { free: 0, fetch: 1, lift: 2, flight: 3, drop: 4, spent: 5 } as const
export type AmmoStage = (typeof AMMO_STAGE)[keyof typeof AMMO_STAGE]

/** Its point is where it stands, posted while it walks. */
export interface Ammo extends Point3 {
  postedAt: number
  sinking: boolean
  stage: AmmoStage
  /** When its stage began, and where it was then. */
  since: number
  from: Point3
  thrower: Thrower | null
  /** The camera's right (+1) or left (−1) it passes on. */
  side: 1 | -1
  /** Its flight's progress last frame (`passedCamera`). */
  prevS: number
  /** Passed the camera this frame (`takeSplat` reads it once). */
  splat: boolean
}

/** Its point is the brute's centre, posted each frame (`copyPoint`). */
export interface Thrower extends Point3 {
  ammo: Ammo | null
  /** Has released its throw: a brute throws once. */
  threw: boolean
}

/** Where a camera is and which way its right and up point, read each frame. */
export interface CameraFrame {
  position: Point3
  right: Point3
  up: Point3
}

export function createAmmo(): Ammo {
  // eslint-disable-next-line sc/no-hot-path-alloc -- cold: once per snowman, as it mounts
  return { x: 0, y: 0, z: 0, postedAt: -1, sinking: false, stage: AMMO_STAGE.free, since: 0, from: { x: 0, y: 0, z: 0 }, thrower: null, side: 1, prevS: 0, splat: false }
}

export function createThrower(): Thrower {
  // eslint-disable-next-line sc/no-hot-path-alloc -- cold: once per brute, as it mounts
  return { x: 0, y: 0, z: 0, ammo: null, threw: false }
}

/** Every snowman alive on the level. */
export const AMMO: Ammo[] = []
/**
 * The brute whose throw is under way, from its call to the end of the flight, and `held`: no new one starts. The Yeti holds
 * them from its tell on (#2261): a snowman thrown from behind the snow as it rose broke a 97 chain two seconds in.
 */
export const THROWING: { current: Thrower | null; held: boolean } = { current: null, held: false }

export function joinAmmo(a: Ammo): void {
  AMMO.push(a)
}

/** Gone (unmounted): its brute's throw ends with it. */
export function leaveAmmo(a: Ammo): void {
  endThrow(a)
  const i = AMMO.indexOf(a)
  if (i >= 0) AMMO.splice(i, 1)
}

export function postAmmo(a: Ammo, at: Point3, sinking: boolean, time: number): void {
  copyPoint(a, at)
  a.sinking = sinking
  a.postedAt = time
}

/** Its brute's part in it is over (shot, landed, gone): the next throw may start. */
export function endThrow(a: Ammo): void {
  const t = a.thrower
  if (!t) return
  if (t.ammo === a) t.ammo = null
  if (THROWING.current === t) THROWING.current = null
  a.thrower = null
}

/** The nearest snowman `t` can pick at `time`: free, walking (posted, not sinking), on the ground within `reach`. */
export function pickAmmo(t: Thrower, time: number, ammo: readonly Ammo[] = AMMO): Ammo | null {
  let best: Ammo | null = null
  let bestSq = BRUTE_THROW.reach * BRUTE_THROW.reach
  for (const a of ammo) {
    if (a.stage !== AMMO_STAGE.free || a.sinking || a.postedAt < 0 || time - a.postedAt > BRUTE_THROW.fresh) continue
    const dx = a.x - t.x
    const dz = a.z - t.z
    const dSq = dx * dx + dz * dz
    if (dSq <= bestSq) {
      bestSq = dSq
      best = a
    }
  }
  return best
}

/** Whether a brute `distance` from the rider, `seen` in its look, may call a snowman now. */
export function mayThrow(t: Thrower, distance: number, seen: boolean): boolean {
  return seen && !THROWING.held && !t.threw && !t.ammo && THROWING.current === null && distance >= BRUTE_THROW.near && distance <= BRUTE_THROW.far
}

/** `t` calls its nearest snowman (`pickAmmo`); false when there is none. */
export function startThrow(t: Thrower, time: number, ammo: readonly Ammo[] = AMMO): boolean {
  const a = pickAmmo(t, time, ammo)
  if (!a) return false
  a.stage = AMMO_STAGE.fetch
  a.since = time
  copyPoint(a.from, a)
  a.thrower = t
  a.splat = false
  t.ammo = a
  THROWING.current = t
  return true
}

/**
 * The brute is shot (or gone) at `time`: a snowman still on its way or held overhead drops where it is and walks on. One
 * already thrown flies on.
 */
export function dropThrow(t: Thrower, time: number): void {
  const a = t.ammo
  if (!a) return
  if (a.stage === AMMO_STAGE.fetch || a.stage === AMMO_STAGE.lift) {
    a.stage = AMMO_STAGE.drop
    a.since = time
    copyPoint(a.from, a)
    endThrow(a)
  }
}

const _hold: Point3 = { x: 0, y: 0, z: 0 }
const _to: Point3 = { x: 0, y: 0, z: 0 }

/** Held over its brute `u` of the way through the wind-up, into `out`. */
export function holdPoint(t: Thrower, u: number, out: Point3): Point3 {
  copyPoint(out, t)
  out.y += BRUTE_THROW.holdFrom + (BRUTE_THROW.holdUp - BRUTE_THROW.holdFrom) * smooth(u)
  return out
}

/** The wind-up's progress (0–1) of `t`'s throw at `time`, −1 when it isn't winding up. */
export function windUp(t: Thrower, time: number): number {
  const a = t.ammo
  if (!a || a.stage !== AMMO_STAGE.lift) return -1
  return clamp01((time - a.since) / BRUTE_THROW.windUpSeconds)
}

/**
 * A picked snowman's place at `time` into `out` (its stage changes as each one ends), and its stage: `free` (out
 * untouched) when it walks. `groundY` is the snow under it, for a drop. The flight aims at the camera every frame, so it
 * lands where the car is at its end; passing the camera sets `splat` once.
 */
export function ammoPose(a: Ammo, time: number, cam: CameraFrame, groundY: number, out: Point3): AmmoStage {
  if (a.stage === AMMO_STAGE.fetch && a.thrower) {
    const u = (time - a.since) / BRUTE_THROW.fetchSeconds
    if (u < 1) return fetchPose(a, a.thrower, u, out)
    a.stage = AMMO_STAGE.lift
    a.since += BRUTE_THROW.fetchSeconds
  }
  if (a.stage === AMMO_STAGE.lift && a.thrower) {
    const t = a.thrower
    const u = (time - a.since) / BRUTE_THROW.windUpSeconds
    if (u < 1) return place(a, holdPoint(t, u, out))
    // The release: from overhead, to the side of the view it is already on.
    holdPoint(t, 1, a.from)
    a.side = sideOf(cam, a.from)
    a.prevS = 0
    a.stage = AMMO_STAGE.flight
    a.since += BRUTE_THROW.windUpSeconds
    t.threw = true
  }
  if (a.stage === AMMO_STAGE.flight) {
    const s = (time - a.since) / BRUTE_THROW.lob.flightS
    lobAt(out, a.from, aimPoint(_to, cam.position, cam.right, cam.up, a.side, BRUTE_THROW.lob), s, BRUTE_THROW.lob.arc)
    if (passedCamera(a.prevS, s) && a.thrower) {
      a.splat = true
      endThrow(a)
    }
    a.prevS = s
    place(a, out)
    if (lobSpent(BRUTE_THROW.lob, s)) a.stage = AMMO_STAGE.spent
    return a.stage
  }
  if (a.stage === AMMO_STAGE.drop) {
    const u = clamp01((time - a.since) / BRUTE_THROW.dropSeconds)
    copyPoint(out, a.from)
    out.y += Math.min(0, groundY - out.y) * u * u
    place(a, out)
    if (u >= 1) a.stage = AMMO_STAGE.free
    return AMMO_STAGE.drop
  }
  return a.stage
}

/** Its hop from where it stood to the brute's hands. */
function fetchPose(a: Ammo, t: Thrower, u: number, out: Point3): AmmoStage {
  lobAt(out, a.from, holdPoint(t, 0, _hold), smooth(u), BRUTE_THROW.fetchArc)
  return place(a, out)
}

function place(a: Ammo, p: Point3): AmmoStage {
  copyPoint(a, p)
  return a.stage
}

/** The camera's side `p` is on. */
function sideOf(cam: CameraFrame, p: Point3): 1 | -1 {
  const { position: c, right: r } = cam
  return (p.x - c.x) * r.x + (p.y - c.y) * r.y + (p.z - c.z) * r.z < 0 ? -1 : 1
}

/** Passed the camera since the last call: true once per throw. */
export function takeSplat(a: Ammo): boolean {
  if (!a.splat) return false
  a.splat = false
  return true
}

/** Shot in flight: the throw's bonus. */
export function inFlight(a: Ammo): boolean {
  return a.stage === AMMO_STAGE.flight
}
