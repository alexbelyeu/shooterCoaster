import { CLUTCH, clutchCount } from '@/entities/enemies/toucanCarry'
import { SCORE_VALUES } from '../scoring'
import { windRead } from './crosswind'
import type { ScoreSource } from './types'

const clutches = (enemies: Parameters<typeof clutchCount>[0][]) => enemies.reduce((n, w) => n + clutchCount(w), 0)

/**
 * Level 8's spider clutches (#1612): each burst in the air, or its swarm hatched and every spider shot (bound by the swarm),
 * already in `maxScore`; the burst kill and its carrier shot while it carries (Dropped!) are its biggest single kills.
 */
export const spiderClutch: ScoreSource = {
  maxKills: (level) => clutches(level.enemies) * CLUTCH.swarm,
  killPoints: (level) => (clutches(level.enemies) > 0
    ? [SCORE_VALUES.templeSpider + CLUTCH.burst, SCORE_VALUES.toucan + CLUTCH.dropped + windRead(level)]
    : []),
}
