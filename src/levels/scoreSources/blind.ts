import { BLIND, blindCount } from '../scoring'
import type { ScoreSource } from './types'

/** An enemy shot while its spotter is blinded: a bonus on the wave's kill, which `level.maxScore` counts in full. */
export const blind: ScoreSource = { killBonus: (_level, w) => (blindCount(w) > 0 ? BLIND.score : 0) }
