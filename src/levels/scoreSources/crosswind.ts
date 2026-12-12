import { READ_THE_WIND, crosswindBonus } from '../scoring'
import type { LevelConfig } from '@/types/level'
import { mooringKills } from './moorings'
import type { ScoreSource } from './types'

/** Crosswind (#1398): bound it as though every enemy, and every moorings crate and raider, were a "Read the Wind!" kill (`level.maxScore` holds `crosswindBonus`). */
export const windRead = (level: LevelConfig) => (level.crosswind ? READ_THE_WIND.bonus : 0)

export const crosswind: ScoreSource = {
  maxScore: (level) => level.enemies.reduce((n, w) => n + w.count * windRead(level), mooringKills(level) * windRead(level)) - crosswindBonus(level.crosswind),
  killBonus: windRead,
}
