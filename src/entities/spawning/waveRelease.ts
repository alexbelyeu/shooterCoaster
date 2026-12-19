import type { Vec3 } from '@/utils/vec3'
import { ENTRY_SECONDS } from './spawnPlacement'

/** The payload of a wave's `releasedBy` bus event (`EnemyWave.releasedBy`): where its members fly in from. */
export interface WaveRelease {
  at: Vec3
  /** Seconds its members take to fly out to their places, a formation's stagger on top (default: the formation's entry). */
  seconds?: number
}

/** A member's entry once its wave is released: from `at`, over the release's `seconds` plus the member's stagger. */
export function releasedEntry<E extends { from: Vec3; seconds: number }>(entry: E, release: WaveRelease): E {
  const seconds = release.seconds === undefined ? entry.seconds : entry.seconds - ENTRY_SECONDS + release.seconds
  return { ...entry, from: release.at, seconds }
}
