import { FLIPPED, padCount } from '../scoring'
import type { ScoreSource } from './types'

/** A rat shot in the air off level 6's crash pads (#1394): a bonus on the wave's kill, which `level.maxScore` counts in full. */
export const flipped: ScoreSource = { killBonus: (_level, w) => (padCount(w) > 0 ? FLIPPED.score : 0) }
