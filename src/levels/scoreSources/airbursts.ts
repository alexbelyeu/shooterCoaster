import { AIRBURST, airburstBonus } from '../scoring'
import type { ScoreSource } from './types'

/** Every lava bomb airbursting with its capped bonus (#1377); its kills are the waves' own. */
export const airbursts: ScoreSource = {
  maxScore: (level) => (level.mechanics?.lavaBombs?.at.length ?? 0) * airburstBonus(AIRBURST.maxExtraKills + 1),
}
