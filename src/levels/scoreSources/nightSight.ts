import { NIGHT_SIGHT } from '../scoring'
import type { ScoreSource } from './types'

// A Night Ride's sight (#2510): its level says so on its night board, and the night shares the day's leaderboard.
export const nightSight: ScoreSource = {
  maxScore: (level) => (level.nightDescription ? NIGHT_SIGHT.maxVisits * NIGHT_SIGHT.score : 0),
}
