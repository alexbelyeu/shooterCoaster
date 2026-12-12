import { THUNDERHEAD, thunderheadCount } from '@/entities/enemies/puffMerge'
import { windRead } from './crosswind'
import type { ScoreSource } from './types'

/** A thunderhead (#1401): a puff's points and its bonus in one kill (`level.maxScore` holds the bonus). */
export const thunderhead: ScoreSource = {
  killPoints: (level, { worth }) => level.enemies.flatMap((w) => (thunderheadCount(w) > 0 ? [worth(w) + THUNDERHEAD.bonus + windRead(level)] : [])),
}
