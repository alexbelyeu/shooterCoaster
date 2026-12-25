import { NIGHT_SIGHT } from '../scoring'
import type { ScoreSource } from './types'

/** A Night Ride's sight (#2510) and a rare visitor (#2561) pay the same a visit; every world has the visitor (#2630), and a run mounts only one of them. */
export const nightSight: ScoreSource = {
  maxScore: () => NIGHT_SIGHT.maxVisits * NIGHT_SIGHT.score,
}
