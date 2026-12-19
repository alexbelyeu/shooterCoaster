/**
 * Level 7's Big Screen (#1409): the hero tower's screen shows the rider live, the car on the rails seen from a hover
 * drone's camera. Pure rules, no three: which drone carries the feed, the static after it is shot, the feed camera's
 * lens, and whether the screen is in the rider's view (`BigScreen.tsx` renders the feed only then). Called every frame,
 * so nothing here allocates.
 */

import { PUCK_HALF } from '@/entities/enemies/hoverDroneMotion'

export interface Vec3Like {
  x: number
  y: number
  z: number
}

/**
 * The screen on a frame off the hero tower's north face, under its bottom tier's crown, turned 45° to the east: down
 * the street the ride runs west along before the helix (22–30 s) it faces the rider, high over the street towers' roofs.
 * No face of the tower can be framed from the helix itself: circling 240 out round faces 130 out, the rider sees each
 * at least ~57° off the heading, at the edge of the view. Its centre's offset from the tower's foot (its east end at
 * the wall), its size, the yaw that turns a plane (+z) to face `normal`, and that normal.
 */
export const BIG_SCREEN = {
  x: 36,
  y: 280,
  z: -191,
  width: 168,
  height: 94.5,
  yaw: (3 * Math.PI) / 4,
  normal: { x: Math.SQRT1_2, y: 0, z: -Math.SQRT1_2 },
} as const

/** The feed's picture, a 16:9 render target, and how often it is drawn. */
export const FEED_SIZE = { width: 192, height: 108 } as const
export const FEED_FPS = 15
/** Seconds of static after the feed's drone is shot; a drone that just flies off cuts with a glitch this long. */
export const STATIC_SECONDS = 1.2
export const LOST_SECONDS = 0.25
/** The feed stays on its drone at least this long before a better one can take it. */
export const HOLD_SECONDS = 3
/** A drone carries the feed from this far from the car (closer, the car would fill the screen) to this far. */
export const FEED_RANGE = { min: 30, max: 520 } as const
/** The lens frames this much round the car (world units each side), between these field-of-view limits (degrees). */
export const FRAME_HALF = 26
export const FEED_FOV = { min: 8, max: 50 } as const
/** Past this the screen is too small in the rider's view to be worth drawing; beyond this grazing (cosine) it is edge-on. */
export const SCREEN_SIGHT = 1400
export const MIN_FACING = 0.2

export type FeedMode = 'live' | 'static' | 'card'

export interface Feed {
  /** The drone whose camera is on air, or null. */
  droneId: string | null
  /** When it went on air. */
  since: number
  /** Static (or a glitch) until this level second. */
  staticUntil: number
  /** Cuts from one drone to another (or to static); kills: those because the feed's drone was shot. */
  cuts: number
  kills: number
}

export function createFeed(): Feed {
  // eslint-disable-next-line sc/no-hot-path-alloc -- cold: once per mount
  return { droneId: null, since: 0, staticUntil: 0, cuts: 0, kills: 0 }
}

export function resetFeed(feed: Feed): void {
  feed.droneId = null
  feed.since = feed.staticUntil = 0
  feed.cuts = feed.kills = 0
}

/** A live drone: its collision target's id and where it is now. */
export interface DroneSample extends Vec3Like {
  id: string
}

/** The car on the rails: where it is and the way it is heading (unit). */
export interface CarFrame {
  position: Vec3Like
  forward: Vec3Like
}

/** How far ahead of the car a drone is along its heading; negative behind. */
function ahead(car: CarFrame, d: Vec3Like): number {
  const f = car.forward
  return (d.x - car.position.x) * f.x + (d.y - car.position.y) * f.y + (d.z - car.position.z) * f.z
}

function distance(a: Vec3Like, b: Vec3Like): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
}

/** Whether a drone can carry the feed: in range of the car, on any side (from behind, it films the car's tail). */
export function canFilm(car: CarFrame, d: Vec3Like): boolean {
  const r = distance(car.position, d)
  return r >= FEED_RANGE.min && r <= FEED_RANGE.max
}

/** Where the rider sees the screen from: the eye and the screen's centre, given only while the screen is in view. */
export interface ScreenSight {
  eye: Vec3Like
  centre: Vec3Like
}

/** Whether drone `d`, between the eye and the screen, projects onto the screen widened by its body (#1520). */
export function blocksScreen(sight: ScreenSight, d: Vec3Like): boolean {
  const { eye, centre } = sight
  const n = BIG_SCREEN.normal
  const toDrone = (d.x - eye.x) * n.x + (d.y - eye.y) * n.y + (d.z - eye.z) * n.z
  const toPlane = (centre.x - eye.x) * n.x + (centre.y - eye.y) * n.y + (centre.z - eye.z) * n.z
  if (toDrone * toPlane <= 0 || Math.abs(toDrone) >= Math.abs(toPlane)) return false
  const t = toPlane / toDrone
  const hx = eye.x + (d.x - eye.x) * t - centre.x
  const hy = eye.y + (d.y - eye.y) * t - centre.y
  const hz = eye.z + (d.z - eye.z) * t - centre.z
  const margin = PUCK_HALF * t
  return Math.abs(hx * n.z - hz * n.x) <= BIG_SCREEN.width / 2 + margin && Math.abs(hy) <= BIG_SCREEN.height / 2 + margin
}

/**
 * Whether drone `d` may be in the rider's view, so the rider can shoot it (#2008): in front of the eye and inside the
 * cone round the view's diagonal, widened by its body. Generous: a drone outside it is off the screen for sure.
 */
export function riderSees(view: RiderView, d: Vec3Like): boolean {
  const dx = d.x - view.eye.x
  const dy = d.y - view.eye.y
  const dz = d.z - view.eye.z
  const r = Math.hypot(dx, dy, dz)
  if (r <= PUCK_HALF) return true
  const along = dx * view.forward.x + dy * view.forward.y + dz * view.forward.z
  if (along <= -PUCK_HALF) return false
  const off = Math.acos(Math.max(-1, Math.min(1, along / r)))
  return off <= Math.atan(view.tanHalfFov * Math.hypot(1, view.aspect)) + Math.atan(PUCK_HALF / r)
}

/**
 * Added to a drone's distance, each past any `FEED_RANGE` so it outranks distance: behind the car (it films the tail,
 * not the nose), in the rider's view (the rider shoots it at once, #2008), hiding the screen in view (#1520).
 */
const BEHIND = 1e3
const SEEN = 1e4
const BLOCKED = 1e5

/** How much worse than its distance a filming drone is: `BEHIND`, `SEEN` and `BLOCKED` summed. */
function penalty(car: CarFrame, d: Vec3Like, sight: ScreenSight | null, view: RiderView | null): number {
  return (ahead(car, d) > 0 ? 0 : BEHIND) + (view !== null && riderSees(view, d) ? SEEN : 0) +
    (sight !== null && blocksScreen(sight, d) ? BLOCKED : 0)
}

/**
 * The best drone in `drones[0..count)` that can film the car, or -1: the nearest one the rider can't see (`view`), in
 * front of the car before behind it, so the feed is on air a while before its drone is a target (#2008); one in view
 * next, and one hiding the screen in view (`sight`) only as a last resort.
 */
export function pickDrone(
  car: CarFrame, drones: readonly DroneSample[], count: number, sight: ScreenSight | null = null, view: RiderView | null = null,
): number {
  let best = -1
  let bestR = Infinity
  for (let i = 0; i < count; i++) {
    const d = drones[i]
    if (!canFilm(car, d)) continue
    const r = distance(car.position, d) + penalty(car, d, sight, view)
    if (r < bestR) {
      best = i
      bestR = r
    }
  }
  return best
}

function indexOf(drones: readonly DroneSample[], count: number, id: string): number {
  for (let i = 0; i < count; i++) if (drones[i].id === id) return i
  return -1
}

/**
 * One step of the feed at level second `now`. `shotId` is a drone hit since the last step: when it is the feed's, the
 * screen cuts to static for `STATIC_SECONDS`. A feed drone gone otherwise (it flew off) cuts with a short glitch; one
 * that has been on air `HOLD_SECONDS` and can no longer film the car (out of range), or that another drone beats on
 * `penalty` (it went behind the car, came into the rider's `view`, or hides the screen in view, `sight`), gives way to the
 * next. Returns the index in `drones` of the drone on air, or -1.
 */
export function stepFeed(
  feed: Feed, now: number, car: CarFrame, drones: readonly DroneSample[], count: number, shotId: string | null,
  sight: ScreenSight | null = null, view: RiderView | null = null,
): number {
  if (feed.droneId !== null) {
    const shot = shotId === feed.droneId
    const at = shot ? -1 : indexOf(drones, count, feed.droneId)
    const held = at >= 0 && now - feed.since >= HOLD_SECONDS
    const tired = held && (!canFilm(car, drones[at]) ||
      penalty(car, drones[at], sight, view) > penalty(car, drones[pickDrone(car, drones, count, sight, view)], sight, view))
    if (at < 0 || tired) {
      feed.droneId = null
      feed.cuts += 1
      if (shot) feed.kills += 1
      if (at < 0) feed.staticUntil = now + (shot ? STATIC_SECONDS : LOST_SECONDS)
    } else {
      return at
    }
  }
  if (now < feed.staticUntil) return -1
  const next = pickDrone(car, drones, count, sight, view)
  if (next >= 0) {
    feed.droneId = drones[next].id
    feed.since = now
  }
  return next
}

/** What the screen shows now: the drone's picture, static, or the still LIVE card (no drone, or no live picture). */
export function feedMode(feed: Feed, now: number, livePicture: boolean): FeedMode {
  if (now < feed.staticUntil) return 'static'
  return feed.droneId !== null && livePicture ? 'live' : 'card'
}

/** The feed camera's vertical field of view (degrees): a zoom lens that keeps the car `FRAME_HALF` from the frame's edge. */
export function feedFov(drone: Vec3Like, car: Vec3Like): number {
  const r = Math.max(1, distance(drone, car))
  const fov = (2 * Math.atan(FRAME_HALF / r) * 180) / Math.PI
  return Math.min(FEED_FOV.max, Math.max(FEED_FOV.min, fov))
}

/** The rider's view: the eye, its unit forward, the vertical half-angle's tangent and the aspect. */
export interface RiderView {
  eye: Vec3Like
  forward: Vec3Like
  tanHalfFov: number
  aspect: number
}

/**
 * Whether a screen of `width` × `height` centred on `centre`, facing `normal` (unit), may be in the rider's view: in
 * front of the eye, within sight, not edge-on, and inside a cone round the view's diagonal widened by the screen's own
 * angular size (generous at the corners; a frame it is in view is never missed).
 */
export function screenInView(view: RiderView, centre: Vec3Like, normal: Vec3Like, width: number, height: number): boolean {
  const dx = centre.x - view.eye.x
  const dy = centre.y - view.eye.y
  const dz = centre.z - view.eye.z
  const r = Math.hypot(dx, dy, dz)
  if (r > SCREEN_SIGHT || r < 1e-6) return false
  if (-(dx * normal.x + dy * normal.y + dz * normal.z) / r < MIN_FACING) return false
  const along = dx * view.forward.x + dy * view.forward.y + dz * view.forward.z
  const halfDiagonal = Math.hypot(width, height) / 2
  if (along <= -halfDiagonal) return false
  const viewHalf = Math.atan(view.tanHalfFov * Math.hypot(1, view.aspect))
  const screenHalf = Math.atan(halfDiagonal / r)
  const off = Math.acos(Math.max(-1, Math.min(1, along / r)))
  return off <= viewHalf + screenHalf
}
