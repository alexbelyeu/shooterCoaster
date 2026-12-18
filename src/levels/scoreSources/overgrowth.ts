import { OVERGROWTH_BONUS } from '../scoring'
import type { ScoreSource } from './types'

/** Overgrowth's creepers, every one cut (no kill of their own). */
export const overgrowth: ScoreSource = {
  maxScore: (level) => (level.mechanics?.overgrowth ? OVERGROWTH_BONUS : 0),
}
