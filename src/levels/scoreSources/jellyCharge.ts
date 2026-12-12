import { SCORE_VALUES } from '../scoring'
import { FULL_CHARGE, jellyWorth } from '../jellyCharge'
import type { ScoreSource } from './types'

/** Charge the Jelly (#1374): a jelly pops at its full charge's worth (`level.maxScore` holds every one popped so). */
export const jellyCharge: ScoreSource = {
  killWorth: (level, w) => (level.jellyCharge && w.type === 'jellyfish' ? jellyWorth(SCORE_VALUES[w.type], FULL_CHARGE) : undefined),
}
