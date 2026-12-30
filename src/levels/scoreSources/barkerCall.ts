import { SCORE_VALUES } from '../scoring'
import { BARKER_CALL, barkerCallBonus, sentDuringCalls } from '../barkerCall'
import { looseBalloonCount } from '@/levels/balloonSplit'
import type { EnemyWave, LevelConfig } from '@/types/level'
import type { ScoreSource } from './types'

// The Barker's Call (#1367): bound it as though every balloon were shot while its colour was called (`level.maxScore` holds a fifth of that).
const called = (level: LevelConfig, w: EnemyWave) => (level.barkerCall && w.type === 'balloon' && sentDuringCalls(level, w) ? BARKER_CALL.multiplier : 1)

export const barkerCall: ScoreSource = {
  // A balloon animal's loose balloons (#1608) are balloons of their colour, so called with it.
  maxScore: (level) => (level.barkerCall
    ? level.enemies.reduce((n, w) => n + w.count * SCORE_VALUES[w.type] * (called(level, w) - 1), looseBalloonCount(level.enemies) * SCORE_VALUES.balloon * (BARKER_CALL.multiplier - 1)) - barkerCallBonus(level)
    : 0),
  killWorth: (level, w) => (called(level, w) > 1 ? SCORE_VALUES[w.type] * called(level, w) : undefined),
}
