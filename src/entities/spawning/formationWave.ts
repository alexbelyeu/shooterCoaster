import type { Vec3 } from '@/utils/vec3'
import type { FormationOrigin } from '@/types/level'
import type { HeightFunction } from '@/utils/terrainNoise'
import { maxReadableDistance } from '../enemies/enemyReadability'
import { entryStart, formationMotion, type FormationMotion } from './formationMotion'
import {
  FORMATIONS, columnSlot, formationFrame, groupStep, slotWorld, type ChoreographedFormation, type FormationFrame,
  type FormationSlot,
} from './formations'
import { ENTRY_SECONDS, ENTRY_STAGGER } from './rideAhead'
import {
  WATER_SEARCH_STEP, WATER_SEARCH_TRIES, clampToBounds, outsideNearField, settle, type PlacementBounds,
} from './placementBounds'
import { eyesOverTime, pickInView, type WaveSight } from './waveSight'
import { ENEMY_PLACEMENT, WATER_DEPTH } from './enemyPlacement'
import { indexAhead, trackView } from './riderView'

const SHORE_PULL_TRIES = 4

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

export interface PlaceWaveInput extends WaveSight {
  camera: Vec3
  formation: ChoreographedFormation
  origin?: FormationOrigin
  slots: readonly FormationSlot[]
  bounds?: PlacementBounds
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
  const frames = new Map<number, { f: FormationFrame; motion: FormationMotion | undefined; eyes: (q: Vec3) => Vec3[] }>()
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
      framed = {
        f,
        motion: formationMotion(formation, f, anchor, startWithin),
        eyes: eyesOverTime(input, reach, group * step + (shift ? ride.entry - input.ride.entry : 0)),
      }
      frames.set(group, framed)
    }
    return framed
  }

  return slots.map((slot) => {
    const { f, motion, eyes } = frameFor(slot.group)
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
      position: surface === 'air' && clearAir ? clearAir(placed, eyes) : placed,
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
