import type { ArcTable } from '@/track/arcLength'
import type { DarkSectionSpec, EnemyType, WallSurface } from '@/types/level'
import { dot, sub, type Vec3 } from '@/utils/vec3'
import { maxReadableDistance } from '../enemies/enemyReadability'
import { HOP } from '../enemies/hopGlideMotion'
import { CLIMB } from '../enemies/climbMotion'
import { BYSTANDER_SPACING, ENEMY_PLACEMENT, climbableWalls, needWalls, wallNormal, wallPoint, type SwarmSlot, type WallSlot } from './enemyPlacement'
import type { RideAhead } from './rideAhead'
import { inRiderFrame, indexAhead, riderFrame, type RiderFrame } from './riderView'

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
 * stretch starts, so the wave is a stretch of shooting (#928). In a dark section every other member takes the wall across
 * the car instead: down a corridor, one wall's spiders all stand in one aim-assist circle (#2690).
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
    if (!dark.length) return [bestSwarmSpot(walls, views, reach, margin)]
    const best = bestSwarmSpot(dark, views, reach, margin)
    const facing = dark.filter((w) => w !== best.wall)
    return facing.length ? [best, bestSwarmSpot(facing, views, reach, margin)] : [best]
  })
  return slots.map((s, i) => {
    const g = ends.findIndex((end) => i < end)
    const { wall, u, v } = spots[g][i % spots[g].length]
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
