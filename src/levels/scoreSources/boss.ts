import { BOSS_SPECS } from '@/entities/bosses/bossSpecs'
import type { LevelConfig } from '@/types/level'
import type { ScoreSource } from './types'

const spec = (level: LevelConfig) => (level.boss ? BOSS_SPECS[level.boss.type] : undefined)

/** A boss's weak points, the last one with its reward. */
export const bossWeakPoints: ScoreSource = {
  maxKills: (level) => spec(level)?.weakPoints.length ?? 0,
  killPoints: (level) => {
    const boss = spec(level)
    return boss ? boss.weakPoints.map((w) => w.score + boss.reward) : []
  },
}

/** A boss's projectiles shot down, each a kill. */
export const bossProjectiles: ScoreSource = {
  maxScore: (level) => {
    const thrown = spec(level)?.projectiles
    return thrown ? thrown.max * thrown.score : 0
  },
  maxKills: (level) => spec(level)?.projectiles?.max ?? 0,
  killPoints: (level) => {
    const thrown = spec(level)?.projectiles
    return thrown ? [thrown.score] : []
  },
}
