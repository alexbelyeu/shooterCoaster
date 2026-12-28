import type { Rng } from '@/utils/rng'
import type { ArcTable } from '@/track/arcLength'
import { horizontal, type Vec3 } from '@/utils/vec3'
import type { Surface } from './enemyPlacement'
import { MAX_LEAD_SHARE, type RideAhead } from './rideAhead'
import { indexAhead, trackTangent } from './riderView'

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

export interface TracksideSlot {
  /** Arc distance past the rider, in the band; a spread band stretches it over the wave's window. */
  ahead: number
  /** Signed horizontal offset to the right of the track. */
  side: number
  /** A repair drone's (`EnemyWave.repairCrew`): the biome posts it by the wave's others. */
  crew?: boolean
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
  const stretch = Math.max(aheadMax - aheadMin, Math.min(ride.window, MAX_LEAD_SHARE * table.length - aheadMin))
  const span = ride.until === undefined ? stretch : Math.max(0, Math.min(stretch, ride.until - aheadMin))
  const [from, to] = ride.within ?? [aheadMin, aheadMin + span]
  return from + ((slot.ahead - aheadMin) / (aheadMax - aheadMin)) * (to - from)
}

export function tracksidePoint(table: ArcTable, riderIndex: number, { ahead, side }: TracksideSlot): Vec3 {
  const i = indexAhead(table, riderIndex, ahead)
  const forward = horizontal(trackTangent(table, i))
  return { x: table.x[i] - forward.z * side, y: 0, z: table.z[i] + forward.x * side }
}
