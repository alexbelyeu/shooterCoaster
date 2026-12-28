import type { ArcTable } from '@/track/arcLength'
import type { Vec3 } from '@/utils/vec3'
import type { EnemyType } from '@/types/level'
import type { HeightFunction } from '@/utils/terrainNoise'
import { maxReadableDistance } from '../enemies/enemyReadability'
import { tracksideAhead, tracksideBand, type TracksideSlot } from './tracksideSlots'
import type { RideAhead } from './rideAhead'
import {
  NEAR_FIELD, clampToBounds, insideBounds, outsideNearField, settle, type KeepOff, type PlacementBounds, type SpotClearer,
} from './placementBounds'
import type { NarrowView } from './narrowView'
import { eyesOverTime, pickInView, type EnemyOut } from './waveSight'
import { ENEMY_PLACEMENT } from './enemyPlacement'
import { dryTracksidePoint, wetTracksidePoint } from './tracksideSpots'
import { ORBITS } from './swimOrbit'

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
  const clearer = surface === 'ground' ? clearGround : undefined
  const seenFrom = eyesOverTime({ table, riderIndex, ride, narrow }, reach)
  // The clearer already goes by the narrow view.
  const view = clearer ? undefined : narrow
  const standing: Vec3[] = []
  const placeAt = (ahead: number, side: number, crew?: boolean): Vec3 => {
    const at = { ahead, side }
    const p = surface === 'water'
      ? wetTracksidePoint(table, riderIndex, at, groundFn, reach, ride.trackScale, ORBITS[type] ? keepOff : null)
      : dryTracksidePoint(table, riderIndex, at, surface, groundFn, reach, ride.trackScale, bounds, keepOff, roam)
    const settled = settle(p, surface, groundFn)
    const placed = outsideNearField(clearer ? settle(clearer(settled, seenFrom, standing, crew), surface, groundFn) : settled, camera)
    const clear = surface === 'ground' ? groundedOutsideNearField(placed, camera, groundFn) : placed
    const spot = bounds && !insideBounds(clear, bounds) ? settle(clampToBounds(clear, bounds), surface, groundFn) : clear
    standing.push(spot)
    return spot
  }
  // Its search already looks across the track, so the mirrored tries would find the same spots.
  const squeezes = view ? view.squeezes.filter((k) => k > 0) : [1]
  const tries = slots.map((slot) => {
    const ahead = tracksideAhead(table, surface, slot, ride)
    return squeezes.map((k) => placeAt(ahead, k === 1 ? slot.side : Math.sign(slot.side) * (sideMin + (Math.abs(slot.side) - sideMin) * k), slot.crew))
  })
  if (!view) return tries.map(([laidOut]) => laidOut)
  const chosen = pickInView({ table, riderIndex, type, groundFn, ride, out }, view, tries.map((spots) => spots.map((p) => [p])))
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
