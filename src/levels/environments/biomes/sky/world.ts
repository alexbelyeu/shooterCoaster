import type { World } from '@/levels/environments/worlds'
import KiteRaider from '@/entities/enemies/KiteRaider'
import GoldenBlimp from '@/entities/bosses/GoldenBlimp'
import { sky } from '.'
import { rides } from './rides'

/**
 * Sky Harbour's chunk (#862): its biome, its kite raiders, its boss (the Golden Blimp holds the slot until the Storm Roc,
 * #1170) and level 9's ride (#1172).
 */
export const world: World = {
  biome: sky,
  enemies: { kiteRaider: KiteRaider },
  bosses: { goldenBlimp: GoldenBlimp },
  rides,
}
