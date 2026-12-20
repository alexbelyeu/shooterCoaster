import type { Vec3 } from '@/utils/vec3'

/** The payload of a wave's `releasedBy` bus event (`EnemyWave.releasedBy`): where its members fly in from. */
export interface WaveRelease {
  at: Vec3
  /** Extra seconds its members take to fly out to their places, on a formation's entry and stagger (default 0). */
  extra?: number
}

/** A member's entry once its wave is released: from `at`, taking the release's `extra` seconds longer. */
export function releasedEntry<E extends { from: Vec3; seconds: number }>(entry: E, { at, extra = 0 }: WaveRelease): E {
  return { ...entry, from: at, seconds: entry.seconds + extra }
}
