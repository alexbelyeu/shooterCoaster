import type { EnemyWave } from '@/types/level'
import type { KillBonus } from './killPop'

/**
 * Level 1's balloon animals (#1608, splits-on-kill): popped, one lets go of `loose` small balloons of its colour that
 * scatter up and away (`balloonSplit.hot.ts`) and slip off unscored `seconds` after the pop. Each is an ordinary balloon
 * kill; the shot that catches the last of a bunch also earns `bunch`. Pure: `scoring.ts` counts them into `maxScore`.
 */
export const BALLOON_SPLIT = {
  loose: 3,
  /** A loose balloon's size against a wave balloon's: drawn, hit and burst at this scale. */
  scale: 0.6,
  /** Game seconds from the pop until a loose balloon is out of view and gone. */
  seconds: 2.6,
  /** Points over the last one's base for catching all `loose` of a bunch. */
  bunch: 25,
  label: 'BUNCH!',
} as const

/** The loose balloons a level's waves can let go: `loose` for every balloon animal. */
export function looseBalloonCount(waves: readonly Pick<EnemyWave, 'type' | 'count'>[]): number {
  return waves.reduce((n, w) => n + (w.type === 'balloonAnimal' ? w.count * BALLOON_SPLIT.loose : 0), 0)
}

const BUNCH: KillBonus = { points: BALLOON_SPLIT.bunch, label: BALLOON_SPLIT.label }

/** The bonus for a bunch's `caught`th loose balloon shot: the bunch's, once all of it is caught. */
export function bunchBonus(caught: number): KillBonus | null {
  return caught === BALLOON_SPLIT.loose ? BUNCH : null
}
