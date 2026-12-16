import { BALLOON_SPLIT, looseBalloonCount } from '@/entities/enemies/balloonSplit'
import { windRead } from './crosswind'
import type { ScoreSource } from './types'

/** A balloon animal's loose balloons (#1608): each a balloon of its colour (so called with it), the last of a bunch with the BUNCH bonus. */
export const balloonSplit: ScoreSource = {
  maxKills: (level) => looseBalloonCount(level.enemies),
  killPoints: (level, { worth }) => (looseBalloonCount(level.enemies) > 0 ? [worth({ type: 'balloon', count: 1 }) + BALLOON_SPLIT.bunch + windRead(level)] : []),
}
