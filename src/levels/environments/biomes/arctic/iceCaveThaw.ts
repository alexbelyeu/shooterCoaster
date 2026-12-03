import type { ArcTable } from '@/track/arcLength'
import type { DarkSectionSpec } from '@/types/level'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { Vec3 } from '@/utils/vec3'
import type { BreakOutSlot } from '@/entities/spawning/breakOut'
import { createRng } from '@/utils/rng'
import { trackFrameAt } from '../../shared/trackClearance'
import { ICE_CAVE, iceCaveArchPoint, iceCaveCrown, iceCaveRings, iceCaveSpan } from './iceCaveGeometry'

/**
 * The Thaw (#1382), pure: snowmen frozen in the ice cave's walls, between its inner and outer shells, that break out onto
 * the floor ahead as the car comes. Each slot is a vertex column of the vault's arch (`iceCaveArchPoint`), so it sits
 * exactly mid-ice; the cave's `breakOut` wave (`LevelRegistry.ts`) leaps from them (`spawning/breakOut.ts`).
 */
export const THAW = {
  /** Frozen snowmen, one per member of the cave's wave, alternating walls. */
  count: 9,
  /** The first and last slot, arc units into the cave: far enough in that the first breaks out once the rider is inside
   *  (its `lead` past the mouth), near enough the end that the last one's landing still lies on the cave floor ahead. */
  firstU: 320,
  lastU: 550,
  /** Arch columns from the foot (`ICE_CAVE.facets` across), cycled: low in the wall to up toward the vault. */
  columns: [2, 4, 3],
  /** Arc units ahead of the rider each breaks out, easing from the first slot's to the last's: far enough to be in view
   *  in the wall (~40 degrees off the heading, 340 out), the later ones nearer so they still land in the cave. */
  leadFirst: 290,
  leadLast: 250,
  /** Its landing: this far on along the track from its slot (no nearer the cave's end than `endClear`), and out from the
   *  rails toward its own wall, cycled. */
  landAhead: 260,
  endClear: 40,
  landOut: [100, 150, 125],
  /** The snowman's model (`Snowman.tsx`, x1.3): its centre over the ground pose, half its height and its half width. */
  centre: 21,
  halfHeight: 47,
  halfWidth: 26,
  /** The frozen shape is flattened to this share of its depth, so it lies inside the ice. */
  flatten: 0.3,
  /** A ground snowman's centre over the floor (`Snowman.tsx`). */
  stand: 26,
} as const

/** A frozen snowman: where it breaks out of and lands (`BreakOutSlot`), its ring, and its frame in the ice. */
export interface ThawSlot extends BreakOutSlot {
  /** Arc distance of its ring. */
  s: number
  /** -1 the track's left wall, 1 the right. */
  wall: number
  /** Unit axes: along the track (either way), up the arch toward the vault, and out of the ice toward the cave's middle. */
  side: Vec3
  up: Vec3
  facing: Vec3
  /** The ice's thickness through it, along `facing`. */
  thickness: number
}

const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(a.x, a.y, a.z) || 1
  return { x: a.x / l, y: a.y / l, z: a.z / l }
}
const cross = (a: Vec3, b: Vec3): Vec3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x })

/** The frozen snowmen in the walls of the ice cave over `section`, in break-out order. */
export function thawSlots(table: ArcTable, section: DarkSectionSpec, groundFn: HeightFunction): ThawSlot[] {
  const span = iceCaveSpan(table, section)
  const rings = iceCaveRings(span)
  const length = span.toS - span.fromS
  const { facets } = ICE_CAVE
  return Array.from({ length: THAW.count }, (_, i) => {
    const share = i / (THAW.count - 1)
    const k = Math.round(((THAW.firstU + (THAW.lastU - THAW.firstU) * share) / length) * rings)
    const s = span.fromS + (length * k) / rings
    const f = trackFrameAt(table, s)
    const crown = iceCaveCrown(s - span.fromS)
    // Column 0 is the left foot: the left wall counts up from it, the right down from the other foot.
    const wall = i % 2 ? 1 : -1
    const column = THAW.columns[i % THAW.columns.length]
    const j = wall < 0 ? column : facets - column
    const inner = iceCaveArchPoint(f, s, crown, j, 0, groundFn)
    const outer = iceCaveArchPoint(f, s, crown, j, 1, groundFn)
    const from = { x: (inner.x + outer.x) / 2, y: (inner.y + outer.y) / 2, z: (inner.z + outer.z) / 2 }
    const climb = sub(iceCaveArchPoint(f, s, crown, j + 1, 0, groundFn), iceCaveArchPoint(f, s, crown, j - 1, 0, groundFn))
    const up = unit(climb.y < 0 ? { x: -climb.x, y: -climb.y, z: -climb.z } : climb)
    // A right-handed frame (side x up = facing), its facing turned toward the track.
    const along = { x: f.tx, y: 0, z: f.tz }
    const flip = dot(cross(along, up), sub(f, from)) < 0 ? -1 : 1
    const side = { x: flip * along.x, y: 0, z: flip * along.z }
    const facing = unit(cross(side, up))

    const lead = THAW.leadFirst + (THAW.leadLast - THAW.leadFirst) * share
    const land = trackFrameAt(table, Math.min(s + THAW.landAhead, span.toS - THAW.endClear))
    // Out toward its own wall: the track's left is +(tz, -tx), as the arch's column 0.
    const out = -wall * THAW.landOut[i % THAW.landOut.length]
    const x = land.x + land.tz * out
    const z = land.z - land.tx * out
    return {
      from, to: { x, y: groundFn(x, z) + THAW.stand, z }, breakS: s - lead,
      s, wall, side, up, facing, thickness: Math.abs(dot(sub(outer, inner), facing)),
    }
  })
}

/** The Thaw's slots for `BiomeDefinition.breakOut`: those of the track's ice cave, none without one. */
export function arcticBreakOut(groundFn: HeightFunction, table: ArcTable, sections: readonly DarkSectionSpec[]): ThawSlot[] {
  const cave = sections.find((s) => s.look === 'ice')
  return cave ? thawSlots(table, cave, groundFn) : []
}

/** The break-out (`IceCave.tsx`): the crack of light on the ice, and the shards it sheds. */
export const THAW_BURST = {
  /** The crack: seconds it glows, seconds it takes to spread, its radius once spread. */
  crackSeconds: 0.9,
  crackSpread: 0.2,
  crackRadius: 70,
  /** Shards per snowman, seconds they fly, their fall (units/s²) and the size of the largest. */
  shards: 10,
  shardSeconds: 1.2,
  gravity: 520,
  shardSize: 9,
} as const

/** A shard's flight from its snowman's slot: velocity (units/s), spin (radians/s) and size. */
export interface ThawShard {
  slot: number
  velocity: Vec3
  spin: number
  size: number
}

/** `THAW_BURST.shards` per slot, flung out of the ice toward the cave's middle and spread along the wall. Seeded, so every run's alike. */
export function thawShards(slots: readonly ThawSlot[]): ThawShard[] {
  const rng = createRng(1382)
  return slots.flatMap((slot, i) => Array.from({ length: THAW_BURST.shards }, () => {
    const out = rng.range(140, 320)
    const along = rng.range(-130, 130)
    const climb = rng.range(-110, 130)
    const v = (axis: 'x' | 'y' | 'z') => slot.facing[axis] * out + slot.side[axis] * along + slot.up[axis] * climb
    return { slot: i, velocity: { x: v('x'), y: v('y') + 60, z: v('z') }, spin: rng.range(-9, 9), size: rng.range(0.35, 1) * THAW_BURST.shardSize }
  }))
}
