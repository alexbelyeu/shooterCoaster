import type { DarkSectionSpec, EnemyType, EnemyWave, Formation, FormationOrigin, WallSurface } from '@/types/level'
import type { ArcTable } from '@/track/arcLength'
import { indexAtT } from '@/track/arcLength.hot'
import type { HardRoute } from '@/track/mechanics'
import { rideProfile, type RideSpeeds } from '@/track/ridePhysics'
import { riddenBetween } from '@/track/ridePhysics.hot'
import { RUN_SECONDS } from '@/levels/pacing'
import { waveWindows } from './waveSchedule'
import { sightClear, type HeightFunction } from '@/utils/terrainNoise'
import type { Rng } from '@/utils/rng'
import type { Vec3 } from '@/utils/vec3'
import { maxReadableDistance } from '../enemies/enemyReadability'
import {
  BYSTANDER_SPACING, ENEMY_PLACEMENT, WATER_DEPTH, WATER_Y, climbableWalls, needWalls, wallNormal, wallPoint,
  type Surface, type SwarmSlot, type WallSlot,
} from './enemyPlacement'
import { CLIMB } from '../enemies/climbMotion'
import { HOP } from '../enemies/hopGlideMotion'
import { LOOK_AHEAD_UNITS, lookAheadDirection } from '@/track/cameraRig.hot'
import { BASE_VERTICAL_FOV, MIN_HORIZONTAL_FOV } from '@/track/cameraFov.hot'
import { EYE_HEIGHT } from '@/track/trackDimensions'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { ORBITS } from './swimOrbit'
import { LOOK_EVERY_S, bestOf, stretchCost, type NarrowView, type OnScreen } from './narrowView'

/**
 * Formation placement, pure. Slots are seeded at level load (so `spawnDigest` stays
 * deterministic per seed); world positions are only known at activation, once the
 * rider's place on the track is.
 */

export type ChoreographedFormation = Exclude<Formation, 'scatter'>

interface FormationSpec {
  /** A bigger wave is split into several groups further along the track. */
  groupSize: number
  /** Between neighbouring slots; the ring's radius. */
  spacing: number
  origin: FormationOrigin
  /** Extra arc distance ahead per later group. */
  groupGap: number
}

export const FORMATIONS: Record<ChoreographedFormation, FormationSpec> = {
  v: { groupSize: 9, spacing: 110, origin: { ahead: 900, side: 280, up: 60 }, groupGap: 700 },
  line: { groupSize: 7, spacing: 90, origin: { ahead: 600, side: 320, up: 0 }, groupGap: 550 },
  school: { groupSize: 15, spacing: 55, origin: { ahead: 800, side: 260, up: 0 }, groupGap: 650 },
  spiral: { groupSize: 12, spacing: 20, origin: { ahead: 900, side: 260, up: 40 }, groupGap: 800 },
  ring: { groupSize: 10, spacing: 150, origin: { ahead: 700, side: 0, up: 10 }, groupGap: 450 },
  // Up: about a tunnel's centre over the rails (`getTunnelDims` `centreUp`); the slots' jitter stays inside its radius.
  column: { groupSize: 8, spacing: 50, origin: { ahead: 250, side: 0, up: 6 }, groupGap: 500 },
}

export const NEAR_FIELD = 40
export const AIR_CLEARANCE = 60
const GROUND_OFFSET = 5
const V_ENTRY_AHEAD = 700
const V_ENTRY_UP = 200
const LINE_ENTRY_DEPTH = 90
const SPIRAL_ENTRY_DEPTH = 30
const SPIRAL_SPIN = Math.PI * 3
const SCHOOL_ENTRY_BACK = 260
const SCHOOL_ENTRY_DEPTH = 40
/** Anchor search: from `ahead` to 1.6 × `ahead` along the track, for a group centre in view (`inView`)… */
const ANCHOR_SEARCH = 1.6
const ANCHOR_SEARCH_STEPS = 8
/** …at least half of `ahead` away in plan, not just over the top of a loop. */
const ANCHOR_MIN_REACH = 0.5
/** A trackside slot's approach cone around the rig's look direction (`inViewOnApproach`). */
const APPROACH_CONE_COS = Math.cos((40 * Math.PI) / 180)
const WATER_SEARCH_STEP = 150
const WATER_SEARCH_TRIES = 12
const SHORE_PULL_TRIES = 4

export interface FormationSlot {
  group: number
  index: number
  groupSize: number
  /** x = right, y = up, z = ahead, in the group's frame. */
  local: Vec3
}

/**
 * `count` members in groups no bigger than the spec's (sizes differ by at most one), each slot jittered by `rng`; `spread`
 * scales the spec's spacing (a wave's `formationSpread`).
 */
export function formationSlots(formation: ChoreographedFormation, count: number, rng: Rng, spread = 1): FormationSlot[] {
  const spec = FORMATIONS[formation]
  const spacing = spec.spacing * spread
  const groups = Math.max(1, Math.ceil(count / spec.groupSize))
  const jitter = spacing * 0.15
  const slots: FormationSlot[] = []
  for (let g = 0; g < groups; g++) {
    const size = Math.floor(count / groups) + (g < count % groups ? 1 : 0)
    for (let i = 0; i < size; i++) {
      const local = slotOffset(formation, i, size, spacing)
      local.x += (rng() - 0.5) * jitter
      local.y += (rng() - 0.5) * jitter
      local.z += (rng() - 0.5) * jitter
      slots.push({ group: g, index: i, groupSize: size, local })
    }
  }
  return slots
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

export function slotOffset(formation: ChoreographedFormation, i: number, n: number, spacing: number): Vec3 {
  switch (formation) {
    case 'v': {
      // The arms climb as well as trail: a flat V seen from its own height reads as a line.
      const k = Math.ceil(i / 2)
      const side = i === 0 ? 0 : i % 2 === 1 ? -1 : 1
      return { x: side * k * spacing, y: k * spacing * 0.6, z: k * spacing * 0.4 }
    }
    case 'line':
      return { x: (i - (n - 1) / 2) * spacing, y: 0, z: 0 }
    case 'school': {
      const r = spacing * Math.sqrt(i + 0.5)
      const a = i * GOLDEN_ANGLE
      return { x: r * Math.cos(a), y: 0, z: r * Math.sin(a) }
    }
    case 'spiral': {
      const a = (i / Math.max(1, n)) * Math.PI * 4
      const r = spacing * (3 + i * 0.9)
      return { x: r * Math.cos(a), y: i * spacing * 0.8, z: r * Math.sin(a) }
    }
    case 'ring': {
      // y here is across the track (see slotWorld), not world up.
      const a = (i / n) * Math.PI * 2
      return { x: spacing * Math.cos(a), y: spacing * Math.sin(a), z: 0 }
    }
    case 'column':
      return { x: 0, y: 0, z: i * spacing }
  }
}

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

export interface FormationFrame {
  /** `track` plus the side / up offsets. */
  origin: Vec3
  track: Vec3
  /** `track`'s sample on the table, where a column's rails start (the straight-ahead fallback's: the rails `ahead` of the rider). */
  index: number
  /** Horizontal unit vectors. */
  forward: Vec3
  right: Vec3
  tangent: Vec3
  sideSign: number
  /** The group's centre is in view where it lands (false: the straight-ahead fallback). */
  seen: boolean
}

/** What the ride does after a wave activates, from the level's ride profile (`track/ridePhysics.ts`). */
export interface RideAhead {
  /** Arc distance the rider covers while the wave flies in (`ENTRY_SECONDS_MAX`); 0 for a wave `inPlace`. */
  entry: number
  /** Live from GO: its members wait at their spots, with no fly-in, so the first shot has a target (#2297). */
  inPlace?: boolean
  /** Comes with the boss out, whose weak points the rider shoots besides it. */
  inFight?: boolean
  /** Arc distance the rider covers over the wave's window (until the next wave, the boss or the end of the run), less `RIDE_PACE_SLACK`. */
  window: number
  /** The level's structure scale: the rig looks `LOOK_AHEAD_UNITS` × this ahead. */
  trackScale: number
  /** Seconds of the wave's window (a swarm's groups arrive along it, `placeWallSwarm`); none, every group arrives at once. */
  seconds?: number
  /** Arc distance the rider is predicted to cover `t` seconds after the wave activates (its ride profile, no slack): where a group arriving then is seen from. */
  riddenAfter?: (t: number) => number
  /** Arc ahead where the wave's stretch ends, the trackside band's spread included (a hard-route wave's merge, #720). */
  until?: number
  /** The wave's own stretch (`EnemyWave.within`), which its trackside slots take instead of the window's. */
  within?: readonly [number, number]
}

/** A formation member flies in over `ENTRY_SECONDS`, the last of its group `ENTRY_STAGGER` later. */
export const ENTRY_SECONDS = 1.2
export const ENTRY_STAGGER = 0.6
/** The longest fly-in of an arriving enemy. */
export const ENTRY_SECONDS_MAX = ENTRY_SECONDS + ENTRY_STAGGER

/**
 * A run may ride less far than its profile (`rideProfile`: slow-mo and a capped hitch slow the ride, not the level
 * timer), so a wave spreads over this share of the arc its window predicts, and the rider still reaches its last.
 */
export const RIDE_PACE_SLACK = 0.85

/**
 * A wave every run meets that spreads along the ride over its window: not a hard-route wave (timed by its junction), a
 * tunnel wave (#1369, hung in its tube), a roost (#1610, hung under the drift's sets) or a row hung on the look (#2416).
 */
export function spreadsAlongRide(w: Pick<EnemyWave, 'route' | 'tunnel' | 'roost' | 'formationOrigin'>): boolean {
  return !w.route && !w.tunnel && !w.roost && !w.formationOrigin?.onLook
}

/**
 * Each wave's `RideAhead`: the ride a run takes from GO, over the wave's fly-in (none for a wave live from GO) and its window (`waveWindows` of the waves
 * every run meets: a hard-route wave never cuts another's window short). A hard-route wave's window is where it arrives
 * to its junction's merge, known only then (`rideToMerge`). A tunnel or roost wave hangs where it is
 * (`spreadsAlongRide`), so it takes no window and cuts none short either.
 */
export function rideAheadOfWaves(
  table: ArcTable,
  speeds: RideSpeeds,
  waves: readonly Pick<EnemyWave, 'spawnDelay' | 'route' | 'tunnel' | 'roost' | 'formationOrigin' | 'within'>[],
  bossAt: number | undefined,
  trackScale: number,
): RideAhead[] {
  const profile = rideProfile(table, speeds, RUN_SECONDS)
  const windows = waveWindows(waves.filter(spreadsAlongRide).map((w) => w.spawnDelay ?? 0), bossAt, RUN_SECONDS)
  let everyRun = 0
  return waves.map((wave) => {
    const [from, to] = spreadsAlongRide(wave) ? windows[everyRun++] : [wave.spawnDelay ?? 0, wave.spawnDelay ?? 0]
    const inPlace = from === 0
    return {
      entry: inPlace ? 0 : riddenBetween(profile, from, from + ENTRY_SECONDS_MAX),
      inPlace,
      inFight: from >= (bossAt ?? Infinity),
      window: RIDE_PACE_SLACK * riddenBetween(profile, from, to),
      trackScale,
      seconds: to - from,
      within: wave.within,
      riddenAfter: (t: number) => riddenBetween(profile, from, from + t),
    }
  })
}

/**
 * A hard-route wave's ride (#720), placed from sample `riderIndex` of the hard route's table: its window and its stretch
 * end at the junction's merge, so its members line the branch (and the lead-in to it) and never the track after it.
 */
export function rideToMerge(route: HardRoute, riderIndex: number, ride: RideAhead): RideAhead {
  const { table, mergeT } = route
  const ahead = (table.s[indexAtT(table, mergeT)] - table.s[riderIndex] + table.length) % table.length
  return { ...ride, window: ahead, until: ahead }
}

/** A group's centre lands this far inside the narrowest screen's half fov (`MIN_HORIZONTAL_FOV`), so the group's width fits. */
const VIEW_HALF_ANGLE_COS = Math.cos((MIN_HORIZONTAL_FOV * 0.4 * Math.PI) / 180)
/** No group or trackside slot leads the rider by more than this share of a lap. */
const MAX_LEAD_SHARE = 0.75

/** Whether the seat faces back at sample `index`: between a backwards mechanic's turntables (`ArcTable.backwards`, #716). */
export function facingBack(table: ArcTable, index: number): boolean {
  const s = table.s[index]
  return !!table.backwards?.some((span) => s > span.from && s < span.to)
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
function underDeck(frame: RiderFrame, p: Vec3): boolean {
  const d = sub(p, frame.eye)
  return Math.abs(dot(d, frame.right)) < -DECK_SLOPE * dot(d, frame.up)
}

function inFrustum(frame: RiderFrame, p: Vec3, reach: number, tanAcross: number, tanUp: number): boolean {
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

/** Arc distance between neighbouring groups: the wave's window shared out, so the rider meets one every `window / groups`. */
export function groupStep(table: ArcTable, formation: ChoreographedFormation, groups: number, ride: RideAhead): number {
  const { groupGap } = FORMATIONS[formation]
  return Math.max(groupGap, Math.min(ride.window, MAX_LEAD_SHARE * table.length) / Math.max(1, groups))
}

/**
 * Anchor for one group: `centre` (its mean slot offset) in view from where the rider is once the group has flown in; sides
 * alternate per group unless only the other is in view. Facing back there (#716), it lies back along the track ridden, on
 * track the rider has passed by the time it lands, its frame turned to the rider's look.
 */
export function formationFrame(
  table: ArcTable,
  riderIndex: number,
  formation: ChoreographedFormation,
  group: number,
  ride: RideAhead,
  reach: number,
  step: number = FORMATIONS[formation].groupGap,
  origin: FormationOrigin = FORMATIONS[formation].origin,
  centre: Vec3 = { x: 0, y: 0, z: 0 },
): FormationFrame {
  const view = trackView(table, indexAhead(table, riderIndex, group * step + ride.entry), ride.trackScale)
  const { ahead, up, onLook } = origin
  const back = facingBack(table, view.index)
  const along = back ? -Math.max(ahead, group * step) : ahead
  const preferred = origin.side * (group % 2 === 0 ? 1 : -1)
  const sides = preferred === 0 ? [0] : [preferred, -preferred]
  for (let k = 0; k <= ANCHOR_SEARCH_STEPS && !onLook; k++) {
    const i = indexAhead(table, view.index, along * (1 + ((ANCHOR_SEARCH - 1) * k) / ANCHOR_SEARCH_STEPS))
    const track = trackPoint(table, i)
    const d = sub(track, view.eye)
    if (Math.hypot(d.x, d.z) < Math.abs(along) * ANCHOR_MIN_REACH) continue // over the top of a loop
    const tangent = trackTangent(table, i)
    // Facing back, the group's forward is the rider's look: a V flies in from down it and marches back up it at the car.
    if (back) Object.assign(tangent, { x: -tangent.x, y: -tangent.y, z: -tangent.z })
    for (const side of sides) {
      const f = frameAt(i, track, tangent, side, up, true)
      if (inView(view, formation === 'column' ? columnSlot(table, f, centre) : slotWorld(formation, f, centre), reach)) return f
    }
  }
  // `onLook`, or the track doubles back (hairpin, loop): anchor straight ahead of where the rider looks.
  const look = horizontal(view.dir)
  const track = { x: view.eye.x + look.x * ahead, y: view.eye.y, z: view.eye.z + look.z * ahead }
  return frameAt(indexAhead(table, view.index, Math.abs(along)), track, look, preferred, up, false)
}

function frameAt(index: number, track: Vec3, tangent: Vec3, side: number, up: number, seen: boolean): FormationFrame {
  const forward = horizontal(tangent)
  const right = { x: -forward.z, y: 0, z: forward.x }
  return {
    origin: { x: track.x + right.x * side, y: track.y + up, z: track.z + right.z * side },
    track,
    index,
    forward,
    right,
    tangent,
    sideSign: side < 0 ? -1 : 1,
    seen,
  }
}

export interface Placement {
  position: Vec3
  /** Entry start: the enemy flies from here to `position` over `entrySeconds`. */
  from: Vec3
  /** Radians the entry unwinds around the vertical axis through `from`. */
  spin: number
  entrySeconds: number
  motion?: FormationMotion
  /** The height a ground pest hangs at, its formation's origin given an `up` (#2260). */
  floor?: { y: number; heading: number }
}

/**
 * How a member moves once it has entered: the whole group on one XZ heading (`atan2(dz, dx)`) so its shape holds,
 * from when the rider comes within `startWithin` of the group's `anchor` (#472: a group placed far ahead would
 * otherwise march off before the rider gets there), or bobbing at its slot, or hanging in a tunnel's tube, barely
 * moving (#1369: a `tunnel` wave). Absent: the enemy's own wander.
 */
export type FormationMotion = { kind: 'march'; heading: number; anchor: Vec3; startWithin: number } | { kind: 'hold' } | { kind: 'hang' }

/** The group heading of a marching member, else undefined. */
export function marchHeading(motion: FormationMotion | undefined): number | undefined {
  return motion?.kind === 'march' ? motion.heading : undefined
}

/** Whether a member may move from `eye`: false only while its group waits for the rider to reach it. */
export function marchMoving(motion: FormationMotion | undefined, eye: Vec3): boolean {
  if (motion?.kind !== 'march') return true
  const { anchor } = motion
  return Math.hypot(eye.x - anchor.x, eye.y - anchor.y, eye.z - anchor.z) <= motion.startWithin
}

/** An interior's walls and roof, already inset: every placement stays inside (the gym's hall, `BiomeDefinition.bounds`). */
export interface PlacementBounds {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  maxY: number
  /** An interior whose rock isn't a box (the mine's cave, #1268): the box clamp first, then this keeps a point inside it. */
  shell?: PlacementShell
}

/** A rock shell placements stay inside, already inset (`caveShell.ts` `CAVE_PLACEMENT`). Neither call allocates. */
export interface PlacementShell {
  inside(x: number, y: number, z: number): boolean
  /** Moves `p` in place to the nearest inside point toward the shell's axis (lower, if it is over the roof there). */
  pullIn(p: Vec3): void
}

/** A circle (XZ) a ground enemy stood away from the track keeps out of: a landmark or a big prop (`BiomeDefinition.keepOff`). */
export interface KeepOff {
  x: number
  z: number
  r: number
}

/** Whether `p` is `margin` or more outside every `keepOff` circle. */
export function clearOfKeepOff(p: Vec3, keepOff: readonly KeepOff[], margin: number): boolean {
  return keepOff.every((c) => Math.hypot(p.x - c.x, p.z - c.z) >= c.r + margin)
}

export function insideBounds(p: Vec3, b: PlacementBounds): boolean {
  return p.x >= b.minX && p.x <= b.maxX && p.z >= b.minZ && p.z <= b.maxZ && p.y <= b.maxY && (!b.shell || b.shell.inside(p.x, p.y, p.z))
}

/** `p` moved to the nearest point inside `b`, or `p` itself with no bounds. */
export function clampToBounds(p: Vec3, b: PlacementBounds | undefined): Vec3 {
  return b ? clampIntoBounds({ x: p.x, y: p.y, z: p.z }, b) : p
}

/** `clampToBounds` in place, for per-frame callers (the intro camera). */
export function clampIntoBounds<T extends Vec3>(p: T, b: PlacementBounds | undefined): T {
  if (!b) return p
  p.x = Math.min(b.maxX, Math.max(b.minX, p.x))
  p.y = Math.min(p.y, b.maxY)
  p.z = Math.min(b.maxZ, Math.max(b.minZ, p.z))
  b.shell?.pullIn(p)
  return p
}

export interface PlaceWaveInput {
  table: ArcTable
  riderIndex: number
  camera: Vec3
  formation: ChoreographedFormation
  origin?: FormationOrigin
  type: EnemyType
  groundFn: HeightFunction
  slots: readonly FormationSlot[]
  ride: RideAhead
  bounds?: PlacementBounds
  /** Moves an air member's spot out of the world's buildings (`BiomeDefinition.clearAir`). */
  clearAir?: SpotClearer
  /** The screen's, when it is too narrow to see the wave as laid out. */
  narrow?: NarrowView
  /** The enemies out already, which a narrow screen's wave is placed round. */
  out?: readonly EnemyOut[]
}

/** World placements for a formation wave's slots, in slot order; on a narrow screen each group where its view needs it most. */
export function placeFormationWave(input: PlaceWaveInput): Placement[] {
  const { slots, narrow } = input
  if (!narrow) return placeFormationAt(input, 1)
  const groups = slots.reduce((n, s) => Math.max(n, s.group + 1), 0)
  const step = groupStep(input.table, input.formation, groups, input.ride)
  // A column stays in its tunnel; in a fight the empty stretches are the boss's to fill.
  const shifts = input.formation === 'column' || input.ride.inFight ? [0] : narrow.shifts
  const tries = shifts.flatMap((shift) => narrow.squeezes.map((squeeze) => placeFormationAt(input, squeeze, shift * step)))
  const chosen = pickInView(input, narrow, Array.from({ length: groups }, (_, group) =>
    tries.map((placed) => placed.filter((_p, i) => slots[i].group === group).map((p) => p.position))))
  return slots.map((slot, i) => tries[chosen[slot.group]][i])
}

/** Seconds after its wave activates that a spot among buildings is looked at from: in once it has flown in, out as a drone climbs away (`DRONE_FLEE`). */
const CLEAR_LOOKS_S = [1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5]
/** The same for a ground enemy among buildings, which stands there from the start. */
const GROUND_LOOKS_S = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6]
/** Ground enemies of one wave among buildings stand at least this far apart. */
const GROUND_SPACING = 210
/** What the 16:9 screen the waves are tuned on sees, a tenth in from its edges. */
const WIDE_VIEW = { tanAcross: 0.9 * Math.tan((BASE_VERTICAL_FOV * Math.PI) / 360) * (16 / 9), tanUp: 0.9 * Math.tan((BASE_VERTICAL_FOV * Math.PI) / 360) }

/** The eyes that have a spot in frame `times` seconds after its wave activates (`further` along the ride for a later group), which the biome's buildings may hide it from. */
function eyesOverTime(
  { table, riderIndex, ride, narrow }: Pick<PlaceWaveInput, 'table' | 'riderIndex' | 'ride' | 'narrow'>, reach: number, times: readonly number[], further = 0,
): (q: Vec3) => Vec3[] {
  const { tanAcross, tanUp } = narrow ?? WIDE_VIEW
  const looks = times.map((t) => riderFrame(table, indexAhead(table, riderIndex, further + (ride.riddenAfter?.(t) ?? ride.entry)), ride.trackScale))
  return (q) => looks.filter((look) => inFrustum(look, q, reach, tanAcross, tanUp) && !underDeck(look, q)).map((look) => look.eye)
}

/** How long after a wave's window its last look is. */
const LOOK_PAST_S = 2
/** The wave's own first look: its members are flying in before it. */
const FIRST_LOOK = Math.ceil(ENTRY_SECONDS / LOOK_EVERY_S)

/** An enemy already out as a wave is placed: what a narrow screen's rider shoots besides it. */
export interface EnemyOut {
  position: Vec3
  type: EnemyType
}

/** For each part of a wave (a group, a trackside enemy) in turn, which try leaves the rider the best stretch with the enemies already out and the wave's other parts. */
function pickInView(
  { table, riderIndex, type, groundFn, ride, clearAir, out = [] }: Pick<PlaceWaveInput, 'table' | 'riderIndex' | 'type' | 'groundFn' | 'ride' | 'clearAir' | 'out'>,
  narrow: NarrowView, parts: readonly (readonly (readonly Vec3[])[])[],
): number[] {
  const { riddenAfter, seconds = 0, trackScale, inPlace } = ride
  const looks: RiderFrame[] = []
  for (let t = 0; riddenAfter && t <= seconds + LOOK_PAST_S; t += LOOK_EVERY_S) {
    looks.push(riderFrame(table, indexAhead(table, riderIndex, riddenAfter(t)), trackScale))
  }
  const first = inPlace ? 0 : FIRST_LOOK
  const seenBy = (p: Vec3, of: EnemyType, from: number) => {
    const reach = maxReadableDistance(of)
    return looks.map((look, i): OnScreen | null => {
      if (i < from || !inFrustum(look, p, reach, narrow.tanAcross, narrow.tanUp) || !terrainClear(look.eye, p, groundFn) || clearAir?.hides?.(look.eye, p)) return null
      const d = sub(p, look.eye)
      const depth = dot(d, look.dir)
      return { across: dot(d, look.right) / depth, up: dot(d, look.up) / depth }
    })
  }
  const there = out.map((e) => seenBy(e.position, e.type, 0)).filter((row) => row.some(Boolean))
  const seen = parts.map((tries) => tries.map((spots) => spots.map((p) => seenBy(p, type, first))))
  const chosen = parts.map(() => 0)
  for (let k = 0; k < parts.length; k++) {
    const others = [...there, ...seen.flatMap((tries, j) => (j === k ? [] : tries[chosen[j]]))]
    chosen[k] = bestOf(seen[k].map((rows) => -stretchCost([...others, ...rows], narrow.tanUp)))
  }
  return chosen
}

/** The wave with its sideways offsets drawn in to `squeeze` of themselves, its groups framed `shift` further along the ride. */
function placeFormationAt(input: PlaceWaveInput, squeeze: number, shift = 0): Placement[] {
  const { table, riderIndex, camera, formation, type, groundFn, bounds, clearAir } = input
  const ride = shift ? { ...input.ride, entry: Math.max(0, input.ride.entry + shift) } : input.ride
  const slots = squeeze === 1 ? input.slots : input.slots.map((s) => ({ ...s, local: { ...s.local, x: s.local.x * squeeze } }))
  const laidOut = input.origin ?? FORMATIONS[formation].origin
  const origin = { ...laidOut, side: laidOut.side * squeeze }
  // Inside an interior's walls, back on its surface (a clamped air slot keeps its clearance under the roof).
  const keepIn = (p: Vec3) => (bounds ? clampToBounds(settle(clampToBounds(p, bounds), surface, groundFn), bounds) : p)
  // A ground pest given a height (level 6's dust in the Medusa's stare, #2260) hangs there.
  const hung = ENEMY_PLACEMENT[type].surface === 'ground' && !!input.origin?.up
  const surface = hung ? 'air' : ENEMY_PLACEMENT[type].surface
  const reach = maxReadableDistance(type)
  const groups = slots.reduce((n, s) => Math.max(n, s.group + 1), 0)
  const step = groupStep(table, formation, groups, ride)
  const frames = new Map<number, { f: FormationFrame; motion: FormationMotion | undefined }>()
  const frameFor = (group: number) => {
    let framed = frames.get(group)
    if (!framed) {
      const members = slots.filter((s) => s.group === group)
      const centre = members.reduce(
        (c, s) => ({ x: c.x + s.local.x / members.length, y: c.y + s.local.y / members.length, z: c.z + s.local.z / members.length }),
        { x: 0, y: 0, z: 0 },
      )
      const at = (from: FormationOrigin) => formationFrame(table, riderIndex, formation, group, ride, reach, step, from, centre)
      let f = at(origin)
      if (surface === 'water') f = findWater(at, origin, groundFn, f)
      const anchor = slotWorld(formation, f, centre)
      // `findWater` can carry a water group's anchor past `reach` of where the rider frames it (#739): start it from there all the same.
      const there = trackView(table, indexAhead(table, riderIndex, group * step + ride.entry), ride.trackScale).eye
      const startWithin = Math.max(reach, Math.hypot(anchor.x - there.x, anchor.y - there.y, anchor.z - there.z))
      framed = { f, motion: formationMotion(formation, f, anchor, startWithin) }
      frames.set(group, framed)
    }
    return framed
  }

  const seenFrom = (further: number) => eyesOverTime(input, reach, CLEAR_LOOKS_S, further)

  return slots.map((slot) => {
    const { f, motion } = frameFor(slot.group)
    let local = slot.local
    // The straight-ahead fallback is off the rails: a column there is a straight one in the air, as the others.
    let position = formation === 'column' && f.seen ? columnSlot(table, f, local) : settle(slotWorld(formation, f, local), surface, groundFn)
    // A fish whose slot is on the shore closes in toward the wet group centre.
    for (let k = 0; k < SHORE_PULL_TRIES && surface === 'water' && groundFn(position.x, position.z) >= WATER_DEPTH; k++) {
      local = { x: local.x * 0.5, y: local.y, z: local.z * 0.5 }
      position = settle(slotWorld(formation, f, local), surface, groundFn)
    }
    const { from, spin } = entryStart(formation, f, position, groundFn)
    const placed = keepIn(outsideNearField(keepIn(position), camera))
    return {
      position: surface === 'air' && clearAir ? clearAir(placed, seenFrom(slot.group * step + (shift ? ride.entry - input.ride.entry : 0))) : placed,
      from: keepIn(outsideNearField(keepIn(from), camera)),
      spin,
      entrySeconds: ENTRY_SECONDS + (ENTRY_STAGGER * slot.index) / Math.max(1, slot.groupSize - 1),
      motion,
      floor: hung ? { y: placed.y, heading: 0 } : undefined,
    }
  })
}

/** Move a water group's anchor further ahead, or across the track: the first with water under it in view, else the first with water under it. */
function findWater(
  frameFor: (origin: FormationOrigin) => FormationFrame,
  base: FormationOrigin,
  groundFn: HeightFunction,
  first: FormationFrame,
): FormationFrame {
  let wet: FormationFrame | null = null
  for (let k = 0; k < WATER_SEARCH_TRIES; k++) {
    for (const side of [base.side, -base.side]) {
      const f = k === 0 && side === base.side
        ? first
        : frameFor({ ...base, side, ahead: base.ahead + k * WATER_SEARCH_STEP })
      if (groundFn(f.origin.x, f.origin.z) >= WATER_DEPTH) continue
      if (f.seen) return f
      wet ??= f
    }
  }
  return wet ?? first
}

/**
 * A column's slot `local.z` down the rails from its head, at the head's height over them: it follows the track, which is
 * clear of the ground wherever it runs (inside a tunnel, under it), so it is not lifted clear of the ground as the others are.
 */
function columnSlot(table: ArcTable, f: FormationFrame, local: Vec3): Vec3 {
  const p = trackPoint(table, indexAhead(table, f.index, local.z))
  return {
    x: p.x + f.origin.x - f.track.x + f.right.x * local.x,
    y: p.y + f.origin.y - f.track.y + local.y,
    z: p.z + f.origin.z - f.track.z + f.right.z * local.x,
  }
}

function slotWorld(formation: ChoreographedFormation, f: FormationFrame, local: Vec3): Vec3 {
  if (formation === 'ring' || formation === 'column') {
    // The hoop stands across the 3D tangent, so it faces the oncoming rider on a slope too; a column runs along it.
    const up = normalize(cross(f.right, f.tangent))
    const s = up.y < 0 ? -1 : 1
    return {
      x: f.origin.x + f.right.x * local.x + s * up.x * local.y + f.tangent.x * local.z,
      y: f.origin.y + f.right.y * local.x + s * up.y * local.y + f.tangent.y * local.z,
      z: f.origin.z + f.right.z * local.x + s * up.z * local.y + f.tangent.z * local.z,
    }
  }
  return {
    x: f.origin.x + f.right.x * local.x + f.forward.x * local.z,
    y: f.origin.y + local.y,
    z: f.origin.z + f.right.z * local.x + f.forward.z * local.z,
  }
}

function settle(p: Vec3, surface: Surface, groundFn: HeightFunction): Vec3 {
  const ground = groundFn(p.x, p.z)
  if (surface === 'ground') return { x: p.x, y: ground + GROUND_OFFSET, z: p.z }
  if (surface === 'water') return { x: p.x, y: Math.max(WATER_Y, ground + GROUND_OFFSET), z: p.z }
  return { x: p.x, y: Math.max(p.y, ground + AIR_CLEARANCE), z: p.z }
}

function entryStart(
  formation: ChoreographedFormation,
  f: FormationFrame,
  position: Vec3,
  groundFn: HeightFunction,
): { from: Vec3; spin: number } {
  switch (formation) {
    case 'v': // from the horizon
      return {
        from: {
          x: position.x + f.forward.x * V_ENTRY_AHEAD,
          y: position.y + V_ENTRY_UP,
          z: position.z + f.forward.z * V_ENTRY_AHEAD,
        },
        spin: 0,
      }
    case 'school': // from under the water, behind its heading
      return {
        from: {
          x: position.x + f.right.x * f.sideSign * SCHOOL_ENTRY_BACK,
          y: WATER_Y - SCHOOL_ENTRY_DEPTH,
          z: position.z + f.right.z * f.sideSign * SCHOOL_ENTRY_BACK,
        },
        spin: 0,
      }
    case 'spiral': // out of the ground under the column
      return {
        from: { x: f.origin.x, y: groundFn(f.origin.x, f.origin.z) - SPIRAL_ENTRY_DEPTH, z: f.origin.z },
        spin: SPIRAL_SPIN,
      }
    case 'ring': // bursting out from the hoop's centre
    case 'column': // streaming out from its head
      return { from: { ...f.origin }, spin: 0 }
    case 'line': // up out of the ground
      return { from: { x: position.x, y: groundFn(position.x, position.z) - LINE_ENTRY_DEPTH, z: position.z }, spin: 0 }
  }
}

/** `anchor`: the group centre its frame was checked in view of from where the rider will be, `startWithin` of that eye. */
function formationMotion(formation: ChoreographedFormation, f: FormationFrame, anchor: Vec3, startWithin: number): FormationMotion | undefined {
  switch (formation) {
    case 'v':
    case 'line': // at the rider
      return { kind: 'march', heading: Math.atan2(-f.forward.z, -f.forward.x), anchor, startWithin }
    case 'school': // across the track
      return { kind: 'march', heading: Math.atan2(f.right.z * -f.sideSign, f.right.x * -f.sideSign), anchor, startWithin }
    case 'ring':
    case 'column':
      return { kind: 'hold' } // drifting off would break the hoop (or leave the tunnel) before the rider gets there
    case 'spiral':
      return undefined
  }
}

export interface TracksideBand {
  aheadMin: number
  aheadMax: number
  sideMin: number
  sideMax: number
  /** The first `share` of a wave's slots lands no further than `max` ahead, so the wave is in view as it arrives. */
  near?: { share: number; max: number }
  /** Ground: the band is stretched over the arc the rider covers in the wave's window (`placeTracksideWave`). */
  spread?: boolean
}

/**
 * Ground: spread evenly from 700 ahead over the wave's window, at least to 2200; water: ~1–14 s of
 * Ocean's ~250 units/s ride, about its gap between waves (#316), and 200–700 to the side: at 160–400 the far sharks of a
 * shoal stood in one aim-assist circle down the tunnel's straight (#1059).
 */
export const TRACKSIDE: Record<'ground' | 'water', TracksideBand> = {
  ground: { aheadMin: 700, aheadMax: 2200, sideMin: 60, sideMax: 400, spread: true },
  water: { aheadMin: 300, aheadMax: 1400, sideMin: 200, sideMax: 700, near: { share: 0.5, max: 900 } },
}

export const tracksideBand = (surface: Surface): TracksideBand => TRACKSIDE[surface === 'water' ? 'water' : 'ground']

/**
 * A slot must be in view on its approach: inside the rig's look cone and readable from the rider
 * `VIEW_LEAD` before it (or at activation, if nearer) and still `VIEW_HOLD` further on.
 */
const VIEW_LEAD = 1100
const VIEW_HOLD = 400

export interface TracksideSlot {
  /** Arc distance past the rider, in the band; a spread band stretches it over the wave's window. */
  ahead: number
  /** Signed horizontal offset to the right of the track. */
  side: number
}

/**
 * A spread band's slots are one per even step of it (jittered within the step), so the stretch has no empty run. `spread`
 * (a wave's `formationSpread`) widens the band's far side, so fewer stand in one aim-assist circle down the track (#1059).
 */
export function tracksideSlots(count: number, surface: Surface, rng: Rng, spread = 1): TracksideSlot[] {
  const band = tracksideBand(surface)
  const { aheadMin, aheadMax, sideMin, near } = band
  const sideMax = band.sideMax * spread
  const nearCount = near ? Math.ceil(count * near.share) : 0
  return Array.from({ length: count }, (_, i) => {
    const ahead = band.spread
      ? aheadMin + ((i + rng()) / count) * (aheadMax - aheadMin)
      : rng.range(aheadMin, i < nearCount ? near!.max : aheadMax)
    const side = rng.range(sideMin, sideMax) * (rng() < 0.5 ? -1 : 1)
    return { ahead, side }
  })
}

/** Arc distance past the rider of a slot: a spread band stretched over the window, never past `MAX_LEAD_SHARE` of a lap or `until`, or over the wave's own `within`. */
export function tracksideAhead(table: ArcTable, surface: Surface, slot: TracksideSlot, ride: RideAhead): number {
  const { aheadMin, aheadMax, spread } = tracksideBand(surface)
  if (!spread) return slot.ahead
  if (ride.within) return ride.within[0] + ((slot.ahead - aheadMin) / (aheadMax - aheadMin)) * (ride.within[1] - ride.within[0])
  const stretch = Math.max(aheadMax - aheadMin, Math.min(ride.window, MAX_LEAD_SHARE * table.length - aheadMin))
  const span = ride.until === undefined ? stretch : Math.max(0, Math.min(stretch, ride.until - aheadMin))
  return aheadMin + ((slot.ahead - aheadMin) / (aheadMax - aheadMin)) * span
}

export interface PlaceTracksideInput {
  table: ArcTable
  riderIndex: number
  camera: Vec3
  type: EnemyType
  groundFn: HeightFunction
  slots: readonly TracksideSlot[]
  ride: RideAhead
  bounds?: PlacementBounds
  keepOff?: readonly KeepOff[]
  /** Moves a ground spot onto open ground (`BiomeDefinition.clearGround`: the city's pavements), given the eyes that see a spot. */
  clearGround?: SpotClearer
  /** The screen's, when it is too narrow to see the wave as laid out. */
  narrow?: NarrowView
  /** The enemies out already, which a narrow screen's wave is placed round. */
  out?: readonly EnemyOut[]
}

export function placeTracksideWave({ table, riderIndex, camera, type, groundFn, slots, ride, bounds, keepOff = [], clearGround, narrow, out }: PlaceTracksideInput): Vec3[] {
  const { surface, roam = 0 } = ENEMY_PLACEMENT[type]
  const reach = maxReadableDistance(type)
  const { sideMin } = tracksideBand(surface)
  const seenFrom = surface === 'ground' && clearGround ? eyesOverTime({ table, riderIndex, ride, narrow }, reach, GROUND_LOOKS_S) : undefined
  const standing: Vec3[] = []
  const placeAt = (ahead: number, side: number): Vec3 => {
    const at = { ahead, side }
    const p = surface === 'water'
      ? wetTracksidePoint(table, riderIndex, at, groundFn, reach, ride.trackScale, ORBITS[type] ? keepOff : null)
      : dryTracksidePoint(table, riderIndex, at, surface, groundFn, reach, ride.trackScale, bounds, keepOff, roam)
    const open = seenFrom && clearGround
      ? clearGround(settle(p, surface, groundFn), (q) => (standing.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < GROUND_SPACING) ? null : seenFrom(settle(q, surface, groundFn))))
      : p
    const placed = outsideNearField(settle(open, surface, groundFn), camera)
    const clear = surface === 'ground' ? groundedOutsideNearField(placed, camera, groundFn) : placed
    return bounds && !insideBounds(clear, bounds) ? settle(clampToBounds(clear, bounds), surface, groundFn) : clear
  }
  if (seenFrom) {
    // The clearer already picks by the screen's own view, each spot apart from the ones before it.
    for (const slot of slots) standing.push(placeAt(tracksideAhead(table, surface, slot, ride), slot.side))
    return standing
  }
  // Its search already looks across the track, so the mirrored tries would find the same spots.
  const squeezes = narrow ? narrow.squeezes.filter((k) => k > 0) : [1]
  const tries = slots.map((slot) => {
    const ahead = tracksideAhead(table, surface, slot, ride)
    return squeezes.map((k) => placeAt(ahead, k === 1 ? slot.side : Math.sign(slot.side) * (sideMin + (Math.abs(slot.side) - sideMin) * k)))
  })
  if (!narrow) return tries.map(([laidOut]) => laidOut)
  const chosen = pickInView({ table, riderIndex, type, groundFn, ride, out }, narrow, tries.map((spots) => spots.map((p) => [p])))
  return tries.map((spots, i) => spots[chosen[i]])
}

/** A pushed ground enemy back on the ground (a camera close above, as over the gym's pit, pushes it down), pushed again till clear. */
function groundedOutsideNearField(p: Vec3, camera: Vec3, groundFn: HeightFunction): Vec3 {
  let q = settle(p, 'ground', groundFn)
  for (let k = 0; k < 4 && Math.hypot(q.x - camera.x, q.y - camera.y, q.z - camera.z) < NEAR_FIELD; k++) {
    // Out along the ground to the near field's edge at this height.
    const dx = q.x - camera.x
    const dz = q.z - camera.z
    const h = Math.hypot(dx, dz) || 1e-6
    const need = Math.sqrt(Math.max(NEAR_FIELD ** 2 - (q.y - camera.y) ** 2, 0)) + 0.01
    q = settle({ x: camera.x + (dx / h) * need, y: q.y, z: camera.z + (dz / h) * need }, 'ground', groundFn)
  }
  return q
}

function tracksidePoint(table: ArcTable, riderIndex: number, { ahead, side }: TracksideSlot): Vec3 {
  const i = indexAhead(table, riderIndex, ahead)
  const forward = horizontal(trackTangent(table, i))
  return { x: table.x[i] - forward.z * side, y: 0, z: table.z[i] + forward.x * side }
}

/** Shares of a slot's side tried nearer the track: inside an interior when its spot is past the walls, and by `bestFacingAround`. */
const SIDE_SCALES = [1, 0.6, 0.35, 0]

/**
 * The slot, or the same spot across the track when only that side is in view on the approach (the inside of a turn);
 * inside `bounds`, also nearer the track. When none is (a tight turn faces the rider away from both sides of the
 * slot's stretch until the last moment, #543): the spot round the slot's track point, clear of the rails, that the
 * rider faces most squarely on the near approach, if that one is in view on the approach; else whichever of it and
 * the spot out along the approach's look (`whereTheApproachLooks`, #494) more of the approach's looks see.
 */
function dryTracksidePoint(
  table: ArcTable, riderIndex: number, slot: TracksideSlot, surface: Surface, groundFn: HeightFunction, reach: number, trackScale: number,
  bounds: PlacementBounds | undefined, keepOff: readonly KeepOff[], roam: number,
): Vec3 {
  const { sideMin } = TRACKSIDE.ground
  for (const scale of bounds ? SIDE_SCALES : [1]) {
    const offset = Math.max(sideMin, Math.abs(slot.side) * scale) * Math.sign(slot.side)
    for (const side of [offset, -offset]) {
      const p = tracksidePoint(table, riderIndex, { ahead: slot.ahead, side })
      if (bounds && !insideBounds(p, bounds)) continue
      if (inViewOnApproach(table, riderIndex, slot.ahead, settle(p, surface, groundFn), reach, trackScale, groundFn)) return p
    }
  }
  const around = bestFacingAround(table, riderIndex, slot, surface, groundFn, reach, trackScale, bounds)
  if (around && inViewOnApproach(table, riderIndex, slot.ahead, settle(around, surface, groundFn), reach, trackScale, groundFn)) return around
  // Not in an interior: its boulders and pieces stand on the floor, and nothing keeps a spot off them.
  const looked = bounds ? null : whereTheApproachLooks(table, riderIndex, slot, surface, groundFn, reach, trackScale, keepOff, roam)
  const aroundSeen = around ? eyesSeeing(table, riderIndex, slot.ahead, settle(around, surface, groundFn), reach, trackScale, groundFn).length : -1
  return (looked && looked.seen > aroundSeen ? looked.p : around) ?? clampToBounds(tracksidePoint(table, riderIndex, slot), bounds)
}

/** Distances out along the rider's look tried by `whereTheApproachLooks`, nearest first. */
const LOOK_SPOT_FIRST = 300
const LOOK_SPOT_STEP = 100

/**
 * A blind approach (#494: Desert's opening climb, pitched at the sky, the track beyond its crest dropping and turning
 * away): no spot near the slot's stretch of track is in view while the rider closes on it. The spot out along the look
 * from the middle of that approach instead, offset by the slot's side: off every rail and `roam` (how far the enemy
 * wanders from its spot, #708) out of `keepOff`, at the distance the most of the approach's looks see (`eyesSeeing`;
 * the nearest of equals). Null if none is.
 */
function whereTheApproachLooks(
  table: ArcTable, riderIndex: number, slot: TracksideSlot, surface: Surface, groundFn: HeightFunction, reach: number, trackScale: number,
  keepOff: readonly KeepOff[], roam: number,
): { p: Vec3; seen: number } | null {
  const { eye, dir } = trackView(table, indexAhead(table, riderIndex, Math.max(0, slot.ahead - VIEW_LEAD) + VIEW_HOLD), trackScale)
  const look = horizontal(dir)
  let best: { p: Vec3; seen: number } | null = null
  for (let d = LOOK_SPOT_FIRST; d < reach; d += LOOK_SPOT_STEP) {
    const p = { x: eye.x + look.x * d - look.z * slot.side, y: 0, z: eye.z + look.z * d + look.x * slot.side }
    if (!clearOfKeepOff(p, keepOff, roam)) continue
    if (!clearOfTrack(table, p, TRACKSIDE.ground.sideMin)) continue
    const seen = eyesSeeing(table, riderIndex, slot.ahead, settle(p, surface, groundFn), reach, trackScale, groundFn).length
    if (seen > (best?.seen ?? 0)) best = { p, seen }
  }
  return best
}

/**
 * A biome's move of a spot `p` out of its buildings: a ground enemy onto open ground (#963), an air enemy into open air
 * (#871). `eyesSeeing` gives, for a candidate spot, the eyes of the approach's looks that have it in their cone, so the
 * biome can pick the one its own buildings hide least (null: not a spot to take); without it (a scatter wave has no approach) the nearest clear spot.
 */
export interface SpotClearer {
  (p: Vec3, eyesSeeing?: (q: Vec3) => Vec3[] | null): Vec3
  /** Whether the biome's buildings stand between `eye` and `p`: a narrow screen's wave is laid out by what they leave in sight (#2508). */
  hides?: (eye: Vec3, p: Vec3) => boolean
}

/** The eyes of the approach's looks, every `FACING_STEP` from `VIEW_LEAD` to `FACING_LAST` before the slot, that have `p` in their cone. */
function eyesSeeing(table: ArcTable, riderIndex: number, ahead: number, p: Vec3, reach: number, trackScale: number, ground?: HeightFunction): Vec3[] {
  const eyes: Vec3[] = []
  for (let at = Math.max(0, ahead - VIEW_LEAD); at <= ahead - FACING_LAST; at += FACING_STEP) {
    if (lookCos(table, riderIndex, at, p, reach, trackScale, ground) >= APPROACH_CONE_COS) {
      eyes.push(trackView(table, indexAhead(table, riderIndex, at), trackScale).eye)
    }
  }
  return eyes
}

/** `clearOfTrack` checks every sixth track sample (~20 units apart on Desert's lap). */
const TRACK_CHECK_STRIDE = 6

/** At least `clearance` from every rail of the lap (and the towers under them). */
function clearOfTrack(table: ArcTable, p: Vec3, clearance: number): boolean {
  for (let j = 0; j < table.count; j += TRACK_CHECK_STRIDE) {
    if (Math.hypot(p.x - table.x[j], p.z - table.z[j]) < clearance) return false
  }
  return true
}

/** Directions tried round a slot's track point, the first on the slot's side. */
const AROUND_DIRECTIONS = 12

/**
 * The spot within the slot's side distance of its track point, inside `bounds` and at least `sideMin` from the rails
 * near it, that the rider faces most squarely on the near approach (`approachFacing`); null if none is clear.
 */
function bestFacingAround(
  table: ArcTable, riderIndex: number, slot: TracksideSlot, surface: Surface, groundFn: HeightFunction, reach: number, trackScale: number,
  bounds?: PlacementBounds,
): Vec3 | null {
  const { sideMin } = TRACKSIDE.ground
  const i = indexAhead(table, riderIndex, slot.ahead)
  const forward = horizontal(trackTangent(table, i))
  let best: Vec3 | null = null
  let bestFacing = -Infinity
  for (const scale of SIDE_SCALES) {
    const r = Math.max(sideMin, Math.abs(slot.side) * scale)
    for (let k = 0; k < AROUND_DIRECTIONS; k++) {
      const a = (k / AROUND_DIRECTIONS) * 2 * Math.PI
      const right = Math.cos(a) * Math.sign(slot.side) * r
      const along = Math.sin(a) * r
      const p = { x: table.x[i] - forward.z * right + forward.x * along, y: 0, z: table.z[i] + forward.x * right + forward.z * along }
      if (bounds && !insideBounds(p, bounds)) continue
      if (!clearOfRails(table, i, p, sideMin)) continue
      const f = approachFacing(table, riderIndex, slot.ahead, settle(p, surface, groundFn), reach, trackScale, groundFn)
      if (f > bestFacing) {
        best = p
        bestFacing = f
      }
    }
  }
  return best
}

/** Arc either side of a slot's track point whose rails a spot round it keeps `clearance` from, sampled every step. */
const RAIL_CHECK_ARC = 600
const RAIL_CHECK_STEP = 20

function clearOfRails(table: ArcTable, index: number, p: Vec3, clearance: number): boolean {
  for (let a = -RAIL_CHECK_ARC; a <= RAIL_CHECK_ARC; a += RAIL_CHECK_STEP) {
    const j = indexAhead(table, index, a)
    if (Math.hypot(p.x - table.x[j], p.z - table.z[j]) < clearance) return false
  }
  return true
}

/**
 * The slot, or across the track, or nearer / further within the band: the first with water under it that is in view on
 * its approach, else the first with water under it, else the slot. A swimmer that laps a circle (`swimOrbit.ts` `ORBITS`,
 * given `keepOff`) takes only open sea (also `sideMin` off every rail of the lap, not just its own stretch's, and out of
 * `keepOff`: the sea stacks, #922), out at the band's far side, its middle or near its rails if there is none at the slot's.
 */
function wetTracksidePoint(
  table: ArcTable, riderIndex: number, slot: TracksideSlot, groundFn: HeightFunction, reach: number, trackScale: number,
  keepOff: readonly KeepOff[] | null,
): Vec3 {
  const { aheadMin, aheadMax, sideMin, sideMax } = TRACKSIDE.water
  const index = buildTrackIndex(table)
  const sign = Math.sign(slot.side)
  let wet: Vec3 | null = null
  for (const offset of [Math.abs(slot.side), sideMax, (sideMin + sideMax) / 2, 2 * sideMin]) {
    let open: Vec3 | null = null
    for (let k = 0; k < WATER_SEARCH_TRIES; k++) {
      const step = (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * WATER_SEARCH_STEP
      const ahead = Math.min(aheadMax, Math.max(aheadMin, slot.ahead + step))
      for (const side of [sign * offset, -sign * offset]) {
        const p = tracksidePoint(table, riderIndex, { ahead, side })
        if (groundFn(p.x, p.z) >= WATER_DEPTH) continue
        wet ??= p
        if (keepOff && (index.near(p.x, p.z, sideMin) || !clearOfKeepOff(p, keepOff, 0))) continue
        if (inViewOnApproach(table, riderIndex, ahead, { x: p.x, y: WATER_Y, z: p.z }, reach, trackScale)) return p
        open ??= p
      }
    }
    if (open || !keepOff) return open ?? wet ?? tracksidePoint(table, riderIndex, slot)
  }
  return wet ?? tracksidePoint(table, riderIndex, slot)
}

function inViewOnApproach(
  table: ArcTable, riderIndex: number, ahead: number, p: Vec3, reach: number, trackScale: number, ground?: HeightFunction,
): boolean {
  const from = Math.max(0, ahead - VIEW_LEAD)
  return lookCos(table, riderIndex, from, p, reach, trackScale, ground) >= APPROACH_CONE_COS
    && lookCos(table, riderIndex, from + VIEW_HOLD, p, reach, trackScale, ground) >= APPROACH_CONE_COS
}

/** The looks `approachFacing` sums: every `FACING_STEP` from the second look of `inViewOnApproach` to `FACING_LAST` before the slot. */
const FACING_STEP = 100
const FACING_LAST = 300

/** How squarely the rider faces `p` over the near approach, summed over its looks. */
function approachFacing(table: ArcTable, riderIndex: number, ahead: number, p: Vec3, reach: number, trackScale: number, ground?: HeightFunction): number {
  let sum = 0
  for (let at = Math.max(0, ahead - VIEW_LEAD + VIEW_HOLD); at <= ahead - FACING_LAST; at += FACING_STEP) {
    sum += lookCos(table, riderIndex, at, p, reach, trackScale, ground)
  }
  return sum
}

/** Cosine between the rider's look `at` past `riderIndex` and the way to `p`; -1 past `reach` or, given its `ground`, behind it. */
function lookCos(table: ArcTable, riderIndex: number, at: number, p: Vec3, reach: number, trackScale: number, ground?: HeightFunction): number {
  const { eye, dir } = trackView(table, indexAhead(table, riderIndex, at), trackScale)
  const d = sub(p, eye)
  const len = Math.hypot(d.x, d.y, d.z)
  if (len > reach) return -1
  return ground && !terrainClear(eye, p, ground) ? -1 : dot(d, dir) / len
}

/** Height over its foot of the point a ground slot is sighted at: the body, not the snow it stands in. */
const SIGHT_HEIGHT = 25
/**
 * No terrain over the line from `eye` to `SIGHT_HEIGHT` over `p` (#937): Antarctica's valley walls and ridges hid most
 * of its trackside snowmen from the rider who was looking right at them.
 */
function terrainClear(eye: Vec3, p: Vec3, ground: HeightFunction): boolean {
  return sightClear(ground, eye.x, eye.y, eye.z, p.x, p.y + SIGHT_HEIGHT, p.z)
}

/** Point on an entry path at `t` (0–1, eased out); `spin` unwinds the horizontal offset around `from`. */
export function entryPoint(out: Vec3, from: Vec3, to: Vec3, t: number, spin: number): Vec3 {
  const u = Math.min(Math.max(t, 0), 1)
  const e = 1 - (1 - u) ** 3
  let dx = (to.x - from.x) * e
  let dz = (to.z - from.z) * e
  if (spin !== 0) {
    const a = spin * (1 - e)
    const c = Math.cos(a)
    const s = Math.sin(a)
    const rx = dx * c - dz * s
    dz = dx * s + dz * c
    dx = rx
  }
  out.x = from.x + dx
  out.y = from.y + (to.y - from.y) * e
  out.z = from.z + dz
  return out
}

/** `p` pushed straight away from the camera to at least `min`. */
export function outsideNearField(p: Vec3, camera: Vec3, min = NEAR_FIELD): Vec3 {
  const d = sub(p, camera)
  const len = Math.hypot(d.x, d.y, d.z)
  if (len >= min) return p
  if (len < 1e-6) return { x: p.x, y: p.y + min, z: p.z }
  const k = min / len
  return { x: camera.x + d.x * k, y: camera.y + d.y * k, z: camera.z + d.z * k }
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }
}
function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z
}
function cross(a: Vec3, b: Vec3): Vec3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }
}
function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1
  return { x: v.x / len, y: v.y / len, z: v.z / len }
}
function horizontal(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.z)
  return len > 1e-9 ? { x: v.x / len, y: 0, z: v.z / len } : { x: 1, y: 0, z: 0 }
}

/** Views of the rider each of a swarm's groups is judged from, over the part of the ride it is in play. */
const SWARM_VIEWS = 6
/** A group is judged from the rider's views over this long from its arrival: about as long as it takes to clear. */
const SWARM_GROUP_SECONDS = 1.5
/**
 * A swarm's groups land evenly from the wave's tell to this long after its window closes (#948, #957): the rider clears a
 * small group in about a second, so the late ones hold the stretch while the next wave is still out of sight (on level 6,
 * the Shield's top, its stop and the auto belay's fall to the pit, where the pack is first seen: 5.5 s left the car's tip
 * over the top of the fall with nothing in frame, #1039).
 */
const SWARM_LAST_LATE = 7.5
/**
 * A swarm splits into groups of at least `SWARM_GROUP_MIN`, up to `SWARM_GROUPS`, each round the spot the rider sees most
 * while that group is in play (#768), from the moment it arrives (#928): on level 6, one after another on the walls beside
 * the car up Alaska, then on the roof over its top as it rolls over (#948), the last ones on the Starr and the Shield the
 * car looks at from the Shield's top and on its fall (#957), so new ones keep landing in frame through the wave, not one burst.
 */
const SWARM_GROUPS = 14
const SWARM_GROUP_MIN = 3
/** Candidate centres across and up each wall, about this far apart. */
const SWARM_CANDIDATE_STEP = 80
/** The rider must see the wall's face at least this square-on (the cosine), not edge-on: a car climbing beside a wall sees it at a slant. */
const SWARM_MIN_FACING = 0.15
export interface PlaceSwarmInput {
  table: ArcTable
  riderIndex: number
  type: EnemyType
  walls: readonly WallSurface[]
  slots: readonly SwarmSlot[]
  ride: RideAhead
  /** The track's dark sections: a group seen from inside one lands only on its `dark` walls. */
  darkSections?: readonly Pick<DarkSectionSpec, 'from' | 'to'>[]
  /** Members landed by the end of each of the first groups, the first landing with the wave (a wave's `swarmLead`); the rest split into groups as without it. */
  lead?: readonly number[]
}

/**
 * Bystander climbers' input, for belay duty (#1391): `near`, the middle of their wave's pests on the floor, puts them on
 * the wall by those pests; `beside`, where their wave's wall pests land, puts them on that wall at that height.
 */
export interface PlaceClimbersInput extends PlaceSwarmInput {
  near?: Vec3
  beside?: { wall: WallSurface; u: number; v: number }
}

/** How far below the wall pests' landing a row `beside` them starts, a fraction of the wall's height: they climb up into view. */
export const BESIDE_DROP = 0.08

/** Where a wave of wall pests' first group lands: the middle of it, on the wall most of it takes (belay duty's climbers go there, #1391). */
export function firstLanding(slots: readonly WallSlot[]): WallSlot | undefined {
  let first = Infinity
  for (const s of slots) first = Math.min(first, s.after ?? 0)
  const group = slots.filter((s) => (s.after ?? 0) === first)
  if (group.length === 0) return undefined
  const counts = new Map<WallSurface, number>()
  for (const s of group) counts.set(s.wall, (counts.get(s.wall) ?? 0) + 1)
  const [[wall]] = [...counts].sort((a, b) => b[1] - a[1])
  const on = group.filter((s) => s.wall === wall)
  return { wall, u: on.reduce((t, s) => t + s.u, 0) / on.length, v: on.reduce((t, s) => t + s.v, 0) / on.length, seed: 0 }
}

/** The wall whose foot comes nearest `p` across the floor. */
export function nearestWall(walls: readonly WallSurface[], p: Vec3): WallSurface {
  const foot = { x: 0, y: 0, z: 0 }
  let best = walls[0]
  let bestD = Infinity
  for (const w of walls) {
    for (let k = 0; k <= 4; k++) {
      wallPoint(w, (w.width * k) / 4, 0, 0, foot)
      const d = Math.hypot(foot.x - p.x, foot.z - p.z)
      if (d < bestD) {
        best = w
        bestD = d
      }
    }
  }
  return best
}

/**
 * The spot on any wall the rider sees face-on, in frame and within reading distance in the most `views`, each view counted
 * by how square-on it sees the wall (#2141: level 6's cave walls the car runs at beat its roof seen edge-on); the nearest
 * to the first on a tie.
 */
function bestSwarmSpot(walls: readonly WallSurface[], views: readonly RiderFrame[], reach: number, margin: number): { wall: WallSurface; u: number; v: number } {
  const spot = { x: 0, y: 0, z: 0 }
  let best = { wall: walls[0], u: walls[0].width / 2, v: walls[0].height / 2 }
  let bestSeen = -1
  let bestDist = Infinity
  for (const wall of walls) {
    const normal = wallNormal(wall)
    const across = Math.max(1, Math.round(wall.width / SWARM_CANDIDATE_STEP))
    const span = wall.height - 2 * margin
    const rows = Math.max(1, Math.round(span / SWARM_CANDIDATE_STEP))
    for (let i = 0; i < across; i++) {
      const u = (wall.width * (i + 0.5)) / across
      for (let k = 0; k < rows; k++) {
        const v = span > 0 ? margin + (span * (k + 0.5)) / rows : wall.height / 2
        wallPoint(wall, u, v, 0, spot, normal)
        let seen = 0
        for (const view of views) {
          const d = sub(view.eye, spot)
          const facing = dot(d, normal) / Math.max(1e-6, Math.hypot(d.x, d.y, d.z))
          if (facing >= SWARM_MIN_FACING && inRiderFrame(view, spot, reach)) seen += facing
        }
        const dist = Math.hypot(spot.x - views[0].eye.x, spot.y - views[0].eye.y, spot.z - views[0].eye.z)
        if (seen > bestSeen || (seen === bestSeen && dist < bestDist)) {
          best = { wall, u, v }
          bestSeen = seen
          bestDist = dist
        }
      }
    }
  }
  return best
}

/**
 * A swarm's walls and its members' spots on them (#516): the members split into groups along the wave's window, each
 * clustered round the spot its stretch of the ride sees most (`bestSwarmSpot`) and arriving (`WallSlot.after`) as its
 * stretch starts, so the wave is a stretch of shooting (#928).
 */
export function placeWallSwarm({ table, riderIndex, type, walls, slots, ride, darkSections, lead = [] }: PlaceSwarmInput): WallSlot[] {
  needWalls(walls)
  const reach = maxReadableDistance(type)
  // A bystander's wall is the one the lanternflies' swarm would take (`placeWallClimbers`).
  const { margin } = ENEMY_PLACEMENT[type].fit ?? HOP
  // `lead`'s groups first, then the rest evenly over up to `SWARM_GROUPS` in all, `SWARM_GROUP_MIN` or more each.
  const led = lead[lead.length - 1] ?? 0
  const rest = slots.length - led
  const even = Math.max(1, Math.min(SWARM_GROUPS - lead.length, Math.floor(rest / SWARM_GROUP_MIN)))
  // Where each group's members end: slot `i` is in the first group that ends after it.
  const ends = lead.concat(Array.from({ length: even }, (_, j) => led + ((j + 1) * rest) / even))
  const groups = ends.length
  const arrivals = Array.from({ length: groups }, (_, g) => swarmArrival(ride, g, groups))
  const spots = Array.from({ length: groups }, (_, g) => {
    const views: RiderFrame[] = []
    let inDark = false
    for (let j = 0; j < SWARM_VIEWS; j++) {
      const i = indexAhead(table, riderIndex, swarmViewAhead(ride, g, groups, arrivals[g], j / (SWARM_VIEWS - 1)))
      inDark ||= !!darkSections?.some((d) => table.t[i] >= d.from && table.t[i] <= d.to)
      views.push(riderFrame(table, i, ride.trackScale))
    }
    const dark = inDark ? walls.filter((w) => w.dark) : []
    return bestSwarmSpot(dark.length ? dark : walls, views, reach, margin)
  })
  return slots.map((s, i) => {
    const g = ends.findIndex((end) => i < end)
    const { wall, u, v } = spots[g]
    const mu = Math.min(margin, wall.width / 2)
    const mv = Math.min(margin, wall.height / 2)
    return {
      wall,
      u: Math.min(wall.width - mu, Math.max(mu, u + s.du)),
      v: Math.min(wall.height - mv, Math.max(mv, v + s.dv)),
      seed: s.seed,
      after: arrivals[g],
    }
  })
}

/**
 * Seconds after its wave activates that group `g` of a swarm lands: the first with the wave, the rest evenly after it, the
 * last `SWARM_LAST_LATE` after the window closes, for the stretch after it (on level 6, the Starr and the Shield from the
 * crest to the bottom of the drop while the next wave, the pack, is still out of sight in the pit). No window: every group at once.
 */
function swarmArrival(ride: RideAhead, g: number, groups: number): number {
  const seconds = ride.seconds ?? 0
  if (groups < 2 || seconds <= 0) return 0
  return (g * (seconds + SWARM_LAST_LATE)) / (groups - 1)
}

/**
 * Arc ahead of the rider at fraction `f` of the views group `g` is judged from: with the ride's profile, the ground the
 * rider covers over `SWARM_GROUP_SECONDS` from the group's arrival, so it lands in frame; without one, or every group
 * arriving at once, its share of the window's arc after the fly-in.
 */
function swarmViewAhead(ride: RideAhead, g: number, groups: number, arrival: number, f: number): number {
  if (!ride.riddenAfter || !ride.seconds) return ride.entry + (ride.window / groups) * (g + f)
  return ride.riddenAfter(arrival + SWARM_GROUP_SECONDS * f)
}

/**
 * Bystander climbers (#518) at the foot of the wall a swarm would take (`placeWallSwarm`: the one the rider sees most over
 * the wave's window, never a perch), in a row across it round that spot, closer together on a narrow wall. With `near`
 * (a wave of floor pests, belay duty #1391) it is the climbable wall nearest them instead, so the pests can go for them;
 * with `beside` (a wave of wall pests) they start on that wall a little below where the pests land, in the rider's view
 * (pests on a perch: on the wall the rider sees most, at the height the rider sees it).
 * `slots` are `bystanderSlots`.
 */
export function placeWallClimbers(input: PlaceClimbersInput): WallSlot[] {
  const climbable = climbableWalls(input.walls)
  const walls = input.near ? [nearestWall(climbable, input.near)] : climbable
  const beside = input.beside && climbable.includes(input.beside.wall) ? input.beside : undefined
  const spot = beside ?? placeWallSwarm({ ...input, walls, slots: [{ du: 0, dv: 0, seed: 0 }] })[0]
  const { wall, u } = spot
  // With wall pests, a little below where they land (or, theirs a perch, where the rider looks on a wall they may climb),
  // with room left to climb; otherwise at the foot.
  const base = input.beside ? Math.max(0, Math.min(spot.v - BESIDE_DROP * wall.height, wall.height - CLIMB.topOut - 4 * CLIMB.step)) : 0
  const n = input.slots.length
  const margin = Math.min(CLIMB.margin, wall.width / 2)
  const spacing = Math.min(BYSTANDER_SPACING, (wall.width - 2 * margin) / Math.max(1, n))
  const row = spacing * (n - 1)
  const first = Math.min(wall.width - margin - row, Math.max(margin, u - row / 2))
  return input.slots.map((s, i) => ({
    wall,
    u: Math.min(wall.width - margin, Math.max(margin, first + i * spacing + s.du * (spacing / BYSTANDER_SPACING))),
    v: base + s.dv * wall.height,
    seed: s.seed,
  }))
}
