import type { ArcTable } from '@/track/arcLength'
import { tAtDistance } from '@/track/arcLength.hot'
import type { TrackParams } from '@/types/level'

// When a level's clouds part (#1400, `mechanics.cloudParting`), pure and biome-free: the sky's `PartingClouds` works it out from the
// running level's own ride (`MechanicProps.trackParams`) and opens the hole (`biomes/sky/cloudParting.ts`).

/** When it tears and when it is full, as the ride's track parameter (`rideProgress`). */
export interface PartingTimes {
  /** The jump gap's landing. */
  tear: number
  /** The first storyboard beat after the landing (level 9's corkscrew, 31 s). */
  full: number
}

/**
 * The tear and full moments from a ride: its jump gap's landing and the next beat. Undefined for a ride without both
 * (`LevelRegistry.test.ts` holds every `cloudParting` level to having them).
 */
export function partingTimes(track: TrackParams, table: ArcTable): PartingTimes | undefined {
  const landing = track.mechanics?.find((m) => m.kind === 'jumpGap')?.to
  if (landing === undefined) return undefined
  const next = track.rideV2?.beats?.find((b) => b.at > landing)?.at
  if (next === undefined) return undefined
  // Mechanics and beats are placed by share of the lap's arc length.
  return { tear: tAtDistance(table, landing * table.length), full: tAtDistance(table, next * table.length) }
}
