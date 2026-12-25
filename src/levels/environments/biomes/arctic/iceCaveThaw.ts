import * as THREE from 'three'
import type { ArcTable } from '@/track/arcLength'
import type { DarkSectionSpec } from '@/types/level'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { Vec3 } from '@/utils/vec3'
import type { BreakOutSlot } from '@/entities/spawning/breakOut'
import { trackFrameAt } from '../../shared/trackClearance'
import { CLINGERS, RAILS_S } from './shelfBreak'
import { STAND_Y } from './shelfBreak.hot'
import * as THAW from './thaw'
import { ICE_CAVE, iceCaveArchPoint, iceCaveCrown, iceCaveRings, iceCaveSpan } from './iceCaveGeometry'

/**
 * The Thaw (#1382), pure: snowmen frozen in the ice cave's walls, between its inner and outer shells, that break out onto
 * the floor ahead as the car comes. Each slot is a vertex column of the vault's arch (`iceCaveArchPoint`), so it sits
 * exactly mid-ice; the cave's `breakOut` wave (`configs/level4.ts`) leaps from them (`spawning/breakOut.ts`).
 */
/** A frozen snowman: where it breaks out of and lands (`BreakOutSlot`), its ring, and its frame in the ice. */
export interface ThawSlot extends BreakOutSlot {
  from: THREE.Vector3
  /** Arc distance of its ring. */
  s: number
  /** -1 the track's left wall, 1 the right. */
  wall: number
  /** Unit axes: along the track (either way), up the arch toward the vault, and out of the ice toward the cave's middle. */
  side: THREE.Vector3
  up: THREE.Vector3
  facing: THREE.Vector3
  /** The ice's thickness through it, along `facing`. */
  thickness: number
}

const v = (p: Vec3) => new THREE.Vector3(p.x, p.y, p.z)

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
    const arch = (col: number, layer: 0 | 1) => v(iceCaveArchPoint(f, s, crown, col, layer, groundFn))
    const inner = arch(j, 0)
    const through = arch(j, 1).sub(inner)
    const from = inner.clone().addScaledVector(through, 0.5)
    const up = arch(j + 1, 0).sub(arch(j - 1, 0)).normalize()
    if (up.y < 0) up.negate()
    // A right-handed frame (side x up = facing), its facing turned toward the track.
    const side = v({ x: f.tx, y: 0, z: f.tz })
    if (side.clone().cross(up).dot(v(f).sub(from)) < 0) side.negate()
    const facing = side.clone().cross(up).normalize()

    const lead = THAW.leadFirst + (THAW.leadLast - THAW.leadFirst) * share
    const land = trackFrameAt(table, Math.min(s + THAW.landAhead, span.toS - THAW.endClear))
    // Out toward its own wall: the track's left is +(tz, -tx), as the arch's column 0.
    const out = -wall * THAW.landOut[i % THAW.landOut.length]
    const x = land.x + land.tz * out
    const z = land.z - land.tx * out
    return {
      from, to: { x, y: groundFn(x, z) + THAW.stand, z }, breakS: s - lead,
      s, wall, side, up, facing, thickness: Math.abs(through.dot(facing)),
    }
  })
}

/** `BiomeDefinition.breakOut`: the Thaw's slots and, past them on the same ride, the last cliffs' `CLINGERS`; none without an ice cave. */
export function arcticBreakOut(groundFn: HeightFunction, table: ArcTable, sections: readonly DarkSectionSpec[]): BreakOutSlot[] {
  const cave = sections.find((s) => s.look === 'ice')
  if (!cave) return []
  return [...thawSlots(table, cave, groundFn), ...CLINGERS.map(({ x, z, breakZ }) => ({
    from: { x, y: 170, z: z - 60 },
    to: { x, y: STAND_Y + THAW.stand, z },
    breakS: RAILS_S + breakZ,
  }))]
}
