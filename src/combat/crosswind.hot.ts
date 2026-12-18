/** The gust blowing now (#1398), for the bullets, aim assist, the tracer and the gust's tells: the current level's schedule on the level timer. */
import { levelSeconds } from '@/core/gameClock'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { useGameStore } from '@/store/useGameStore'
import { gustAt, type Gust } from './crosswind'

let cachedLevel: string | null = null
let cachedGusts: readonly Gust[] | undefined

/** The current level's gusts (undefined on a still level). */
export function levelGusts(): readonly Gust[] | undefined {
  const level = useGameStore.getState().currentLevel
  if (level !== cachedLevel) {
    cachedLevel = level
    cachedGusts = level ? getLevelConfig(level)?.crosswind : undefined
  }
  return cachedGusts
}

/** The wind now, signed across the view (+ blows right), -1..1; 0 between gusts, outside a run and on a still level. */
export function windNow(): number {
  const gusts = levelGusts()
  if (!gusts || useGameStore.getState().phase !== 'playing') return 0
  return gustAt(gusts, levelSeconds())
}
