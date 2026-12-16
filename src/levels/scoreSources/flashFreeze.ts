import { FLASH_FREEZE } from '@/combat/flashFreeze'
import type { ScoreSource } from './types'

/** Flash Freeze (#1381): every kill's statue shot to pieces (a shatter is no kill). */
export const flashFreeze: ScoreSource = {
  maxScore: (level) => (level.combat?.freeze ? level.enemies.reduce((n, w) => n + w.count, 0) * FLASH_FREEZE.shatterBonus : 0),
}
