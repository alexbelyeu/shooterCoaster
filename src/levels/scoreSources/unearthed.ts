import { UNEARTHED, wakeCount } from '../scoring'
import type { ScoreSource } from './types'

/** A sand wake shot under the sand (#1361): a bonus on the wave's kill, which `level.maxScore` counts in full. */
export const unearthed: ScoreSource = { killBonus: (_level, w) => (wakeCount(w) > 0 ? UNEARTHED.score : 0) }
