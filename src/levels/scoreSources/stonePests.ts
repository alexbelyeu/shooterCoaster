import { STONE_GAZE } from '@/combat/stoneGaze'
import type { ScoreSource } from './types'

/** Stone pests (#1892): any pest the Medusa's gaze holds, shot to pieces (the shatter is on top of its kill). */
export const stonePests: ScoreSource = {
  maxScore: (level) => (level.boss?.type === 'medusa' ? level.enemies.reduce((n, w) => n + w.count, 0) * STONE_GAZE.shatterBonus : 0),
}
