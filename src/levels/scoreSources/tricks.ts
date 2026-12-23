import { TRICK_GAP_S, TRICK_POINTS } from '@/combat/trickShots'
import { RUN_SECONDS } from '../pacing'
import type { ScoreSource } from './types'

/** Trick shots (#2459): bound them as though one were called every time the gap allows, on a wave's kill each. */
export const tricks: ScoreSource = {
  maxScore: (level) => Math.min(level.enemies.reduce((n, w) => n + w.count, 0), Math.floor(RUN_SECONDS / TRICK_GAP_S) + 1) * TRICK_POINTS,
  killBonus: () => TRICK_POINTS,
}
