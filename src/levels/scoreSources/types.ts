import type { EnemyWave, LevelConfig } from '@/types/level'

export interface KillContext {
  /** A wave's enemy at its base worth: its score, or the first source's `killWorth`. */
  worth(wave: EnemyWave): number
  /** Its worth plus every source's `killBonus`. */
  kill(wave: EnemyWave): number
}

/** One bonus mechanic's share of a level's score bound (`scoreLimits.ts`), before the top combo multiplier; a missing member adds nothing. */
export interface ScoreSource {
  /** Points on top of `level.maxScore`. */
  maxScore?(level: LevelConfig): number
  maxKills?(level: LevelConfig): number
  killPoints?(level: LevelConfig, ctx: KillContext): readonly number[]
  /** Sources answer for disjoint enemy types, so their order doesn't matter. */
  killWorth?(level: LevelConfig, wave: EnemyWave): number | undefined
  killBonus?(level: LevelConfig, wave: EnemyWave): number
}
