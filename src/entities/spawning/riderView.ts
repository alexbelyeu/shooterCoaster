import type { ArcTable } from '@/track/arcLength'
import { cross, dot, horizontal, normalize, sub, type Vec3 } from '@/utils/vec3'
import { BASE_VERTICAL_FOV, MIN_HORIZONTAL_FOV } from '@/track/cameraFov.hot'
import { facesBackAt } from '@/track/arcLength.hot'
import { LOOK_AHEAD_UNITS, lookAheadDirection } from '@/track/cameraRig.hot'
import { EYE_HEIGHT } from '@/track/trackDimensions'
import { sightClear, type HeightFunction } from '@/utils/terrainNoise'

/** Sample index `dist` arc units past `index`, wrapping around the closed track. */
export function indexAhead(table: ArcTable, index: number, dist: number): number {
  const { s, length, count } = table
  const target = (((s[index] + dist) % length) + length) % length
  let lo = 0
  let hi = count - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (s[mid] < target) lo = mid
    else hi = mid
  }
  return target - s[lo] < s[hi] - target ? lo : hi
}

export function trackTangent(table: ArcTable, i: number): Vec3 {
  // The last sample repeats the first (t = 1 is t = 0).
  const n = table.count - 1
  const a = (i - 1 + n) % n
  const b = (i + 1) % n
  return normalize({ x: table.x[b] - table.x[a], y: table.y[b] - table.y[a], z: table.z[b] - table.z[a] })
}

export function trackPoint(table: ArcTable, i: number): Vec3 {
  return { x: table.x[i], y: table.y[i], z: table.z[i] }
}

/** The rails' up at sample `i` (`trackGeometry.ts` `seatUp`'s): world up unless the curve rolls. */
function trackUp(table: ArcTable, i: number): Vec3 {
  const { ups } = table
  return ups ? { x: ups.x[i], y: ups.y[i], z: ups.z[i] } : { x: 0, y: 1, z: 0 }
}

/** A group's centre lands this far inside the narrowest screen's half fov (`MIN_HORIZONTAL_FOV`), so the group's width fits. */
const VIEW_HALF_ANGLE_COS = Math.cos((MIN_HORIZONTAL_FOV * 0.4 * Math.PI) / 180)

/** Whether the seat faces back at sample `index`. */
export function facingBack(table: ArcTable, index: number): boolean {
  return facesBackAt(table, table.s[index])
}

/**
 * Where the rig looks from track sample `index`: its eye (the rail point) and unit look direction (`seatPose`'s look,
 * unsmoothed: on a rolling track the seats sit `EYE_HEIGHT` along the rails' up, which turns the look with the rails;
 * on a backwards stretch it is turned half round the rails' up, back down the track ridden).
 */
export interface TrackView {
  index: number
  eye: Vec3
  dir: Vec3
}

export function trackView(table: ArcTable, index: number, trackScale: number): TrackView {
  const eye = trackPoint(table, index)
  const aheadIndex = indexAhead(table, index, LOOK_AHEAD_UNITS * trackScale)
  const toAhead = sub(trackPoint(table, aheadIndex), eye)
  if (table.ups) {
    const up = trackUp(table, index)
    const upAhead = trackUp(table, aheadIndex)
    const h = EYE_HEIGHT * trackScale
    toAhead.x += h * (upAhead.x - up.x)
    toAhead.y += h * (upAhead.y - up.y)
    toAhead.z += h * (upAhead.z - up.z)
  }
  const dir = lookAheadDirection(trackTangent(table, index), normalize(toAhead), { x: 0, y: 0, z: 0 })
  if (table.ups && Math.hypot(dir.x, dir.z) < 1e-3) {
    // A drop track's shaft points straight down; the car falls upright looking along `dropHeading`, the rails' up there.
    const up = trackUp(table, index)
    Object.assign(dir, normalize({ x: up.x, y: 0, z: up.z }))
  }
  if (facingBack(table, index)) {
    const up = trackUp(table, index)
    const along = 2 * dot(dir, up)
    dir.x = along * up.x - dir.x
    dir.y = along * up.y - dir.y
    dir.z = along * up.z - dir.z
  }
  return { index, eye, dir }
}

/**
 * A spot counts as in the rider's frame this far inside the narrowest screen's frustum (`MIN_HORIZONTAL_FOV` across,
 * `BASE_VERTICAL_FOV` up), so a small group round it still fits.
 */
const FRAME_MARGIN = 0.8
const FRAME_TAN_ACROSS = FRAME_MARGIN * Math.tan((MIN_HORIZONTAL_FOV * Math.PI) / 360)
const FRAME_TAN_UP = FRAME_MARGIN * Math.tan((BASE_VERTICAL_FOV * Math.PI) / 360)

/** The rider's frame at a track sample: `trackView`'s look, with the rails' up turned square to it. */
export interface RiderFrame extends TrackView {
  right: Vec3
  up: Vec3
}

export function riderFrame(table: ArcTable, index: number, trackScale: number): RiderFrame {
  const view = trackView(table, index, trackScale)
  let right = cross(view.dir, trackUp(table, index))
  if (Math.hypot(right.x, right.y, right.z) < 1e-3) right = cross(view.dir, { x: 0, y: 0, z: 1 })
  right = normalize(right)
  return { ...view, right, up: cross(right, view.dir) }
}

/**
 * Whether `p` is on the rider's screen from `frame`: in front, within `reach` and inside the frustum's margin, across and up
 * along the rails' up (on a banked or climbing stretch that is not the world's). The wall swarm is placed with it; formations
 * and trackside slots still use `inView`'s horizontal cone, which their placement and every level's pacing are tuned to.
 */
export function inRiderFrame(frame: RiderFrame, p: Vec3, reach: number): boolean {
  return inFrustum(frame, p, reach, FRAME_TAN_ACROSS, FRAME_TAN_UP)
}

/** How far out the deck reaches either side of the rails for each unit the eye sits over it. */
const DECK_SLOPE = 1.5

/** Whether the deck the car rides hides `p`: the line to it dips through the rails before it is out over their edge, as on a lift for a spot up the street. */
export function underDeck(frame: RiderFrame, p: Vec3): boolean {
  const d = sub(p, frame.eye)
  return Math.abs(dot(d, frame.right)) < -DECK_SLOPE * dot(d, frame.up)
}

export function inFrustum(frame: RiderFrame, p: Vec3, reach: number, tanAcross: number, tanUp: number): boolean {
  const d = sub(p, frame.eye)
  const depth = dot(d, frame.dir)
  if (depth <= 0 || Math.hypot(d.x, d.y, d.z) > reach) return false
  return Math.abs(dot(d, frame.right)) <= tanAcross * depth && Math.abs(dot(d, frame.up)) <= tanUp * depth
}

export function inView(view: TrackView, p: Vec3, reach: number): boolean {
  const d = sub(p, view.eye)
  const plan = Math.hypot(d.x, d.z)
  if (plan < 1e-6 || Math.hypot(d.x, d.y, d.z) > reach) return false
  const f = horizontal(view.dir)
  return (d.x * f.x + d.z * f.z) / plan >= VIEW_HALF_ANGLE_COS
}

/** Height over its foot of the point a ground slot is sighted at: the body, not the snow it stands in. */
const SIGHT_HEIGHT = 25
/**
 * No terrain over the line from `eye` to `SIGHT_HEIGHT` over `p` (#937): Antarctica's valley walls and ridges hid most
 * of its trackside snowmen from the rider who was looking right at them.
 */
export function terrainClear(eye: Vec3, p: Vec3, ground: HeightFunction): boolean {
  return sightClear(ground, eye.x, eye.y, eye.z, p.x, p.y + SIGHT_HEIGHT, p.z)
}
