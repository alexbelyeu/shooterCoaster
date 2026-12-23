import { TRICKS, TRICK_GAP_S } from '@/combat/trickShots'
import { RUN_SECONDS } from '../pacing'
import type { ScoreSource } from './types'

const best = Math.max(...Object.values(TRICKS).map((t) => t.points))

/** Trick shots (#2459): bound them as though the best one were called every time the gap allows, on a wave's kill each. */
export const tricks: ScoreSource = {
  maxScore: (level) => Math.min(level.enemies.reduce((n, w) => n + w.count, 0), Math.floor(RUN_SECONDS / TRICK_GAP_S) + 1) * best,
  killBonus: () => best,
}
