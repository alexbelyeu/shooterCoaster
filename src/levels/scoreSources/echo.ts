import type { EnemyWave, LevelConfig } from '@/types/level'
import { ECHO_KILL, addedBy } from '../scoring'
import { rides as mineRides } from '../environments/biomes/mine/rides'
import type { ScoreSource } from './types'

// The Singing Geode (#1413) is ride data in the mine's chunk (`LevelRide.singingGeode`), so the bound reads the mine's rides.
const sings = (level: LevelConfig) => Boolean((level.ride ?? mineRides[level.id])?.singingGeode)

/** The bats a wave brings that `level.maxScore` gives no "Echo!": every bat outside a dark wave, and any it frees. */
const unechoedBats = (w: EnemyWave) =>
  (w.type === 'bat' && !w.echo ? w.count : 0) + addedBy(w).reduce((n, g) => n + (g.type === 'bat' ? g.count : 0), 0)

/**
 * Echo (#1410): a bat from a wave in the dark pays it (`Bat.tsx`), which `level.maxScore` counts in full. The Singing
 * Geode's cavern-wide echo (#1841) can outline every bat still up, so on its level any bat can pay one: the rest are added here.
 */
export const echo: ScoreSource = {
  maxScore: (level) => (sings(level) ? level.enemies.reduce((n, w) => n + unechoedBats(w), 0) * ECHO_KILL.score : 0),
  killBonus: (level, w) => (w.echo || (w.type === 'bat' && sings(level)) ? ECHO_KILL.score : 0),
}
