import type { Formation, FormationOrigin } from '@/types/level'
import { cross, horizontal, normalize, sub, type Vec3 } from '@/utils/vec3'
import type { Rng } from '@/utils/rng'
import type { ArcTable } from '@/track/arcLength'
import { MAX_LEAD_SHARE, type RideAhead } from './rideAhead'
import { facingBack, inView, indexAhead, trackPoint, trackTangent, trackView } from './riderView'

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
/** Anchor search: from `ahead` to 1.6 × `ahead` along the track, for a group centre in view (`inView`)… */
const ANCHOR_SEARCH = 1.6
const ANCHOR_SEARCH_STEPS = 8
/** …at least half of `ahead` away in plan, not just over the top of a loop. */
const ANCHOR_MIN_REACH = 0.5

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

/**
 * A column's slot `local.z` down the rails from its head, at the head's height over them: it follows the track, which is
 * clear of the ground wherever it runs (inside a tunnel, under it), so it is not lifted clear of the ground as the others are.
 */
export function columnSlot(table: ArcTable, f: FormationFrame, local: Vec3): Vec3 {
  const p = trackPoint(table, indexAhead(table, f.index, local.z))
  return {
    x: p.x + f.origin.x - f.track.x + f.right.x * local.x,
    y: p.y + f.origin.y - f.track.y + local.y,
    z: p.z + f.origin.z - f.track.z + f.right.z * local.x,
  }
}

export function slotWorld(formation: ChoreographedFormation, f: FormationFrame, local: Vec3): Vec3 {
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
