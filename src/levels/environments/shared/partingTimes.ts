import type { ArcTable } from '@/track/arcLength'
import type { TrackParams } from '@/types/level'

// When a level's clouds part (#1400, `environment.cloudParting`), pure and biome-free: `LevelScene` works it out from the
// running level's own ride and hands it to the sky's Features, which opens the hole (`biomes/sky/cloudParting.ts`).

/** When it tears and when it is full, as the ride's track parameter (`rideProgress`). */
export interface PartingTimes {
  /** The jump gap's landing. */
  tear: number
  /** The first storyboard beat after the landing (level 9's corkscrew, 31 s). */
  full: number
}

/** The track parameter where the ride has covered `share` of its lap's arc length (mechanics and beats are placed so). */
function tAtShare(table: ArcTable, share: number): number {
  const s = share * table.length
  let lo = 0
  let hi = table.count - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (table.s[mid] < s) lo = mid
    else hi = mid
  }
  const span = table.s[hi] - table.s[lo]
  const k = span > 0 ? (s - table.s[lo]) / span : 0
  return table.t[lo] + k * (table.t[hi] - table.t[lo])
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
  return { tear: tAtShare(table, landing), full: tAtShare(table, next) }
}
