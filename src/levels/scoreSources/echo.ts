import { ECHO_KILL } from '../scoring'
import type { ScoreSource } from './types'

/** Echo (#1410): only a bat from a wave in the dark can pay it (`Bat.tsx`), which `level.maxScore` counts in full. */
export const echo: ScoreSource = { killBonus: (_level, w) => (w.echo ? ECHO_KILL.score : 0) }
