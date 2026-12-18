import type { EnemyWave } from '@/types/level'

/**
 * Level 1's balloon animals (#1608, splits-on-kill): popped, one lets go of `loose` small balloons of its colour that
 * scatter up and away (`entities/enemies/balloonSplit.hot.ts`, which holds their size and flight time) and slip off unscored after the pop. Each is an ordinary balloon
 * kill; the shot that catches the last of a bunch also earns `bunch`. Pure: `scoring.ts` counts them into `maxScore`.
 */
export const BALLOON_SPLIT = {
  loose: 3,
  /** Points over the last one's base for catching all `loose` of a bunch. */
  bunch: 25,
} as const

/** The loose balloons a level's waves can let go: `loose` for every balloon animal. */
export function looseBalloonCount(waves: readonly Pick<EnemyWave, 'type' | 'count'>[]): number {
  return waves.reduce((n, w) => n + (w.type === 'balloonAnimal' ? w.count * BALLOON_SPLIT.loose : 0), 0)
}
