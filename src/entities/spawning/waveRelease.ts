import type { Vec3 } from '@/utils/vec3'

/** The payload of a wave's `releasedBy` bus event (`EnemyWave.releasedBy`): where its members fly in from. */
export interface WaveRelease {
  at: Vec3
}
