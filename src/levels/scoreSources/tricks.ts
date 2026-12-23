import { TRICK_POINTS } from '@/combat/trickShots'
import type { ScoreSource } from './types'

/** A trick shot's points on a wave's kill (#2459); `level.maxScore` counts a run's worth. */
export const tricks: ScoreSource = {
  killBonus: () => TRICK_POINTS,
}
