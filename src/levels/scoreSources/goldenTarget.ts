import { GOLDEN_TARGET } from '../scoring'
import type { ScoreSource } from './types'

/** Every level counts one (#1304): it is ride data in the world's chunk, which the registry-built bound can't read; `medals.test.ts` holds every level to one. */
export const goldenTarget: ScoreSource = {
  maxScore: () => GOLDEN_TARGET.score,
  maxKills: () => 1,
  killPoints: () => [GOLDEN_TARGET.score],
}
