import type { World } from '@/levels/environments/worlds'
import KiteRaider from '@/entities/enemies/KiteRaider'
<<<<<<< HEAD
import StormRoc from '@/entities/bosses/StormRoc'
=======
import StormPuff from '@/entities/enemies/StormPuff'
import GoldenBlimp from '@/entities/bosses/GoldenBlimp'
>>>>>>> origin/main
import { sky } from '.'
import { rides } from './rides'
import { SKY_ENEMY_WARMUP } from '@/entities/enemies/skyEnemyAssets'
import { STORM_ROC_WARMUP } from '@/entities/bosses/stormRocAssets'

/**
<<<<<<< HEAD
 * Sky Harbour's chunk (#862): its biome, its kite raiders, its boss (the Storm Roc, #1174) and
 * level 9's ride (#1172).
 */
export const world: World = {
  biome: sky,
  enemies: { kiteRaider: KiteRaider },
  bosses: { stormRoc: StormRoc },
  warmup: [...SKY_ENEMY_WARMUP, ...STORM_ROC_WARMUP],
=======
 * Sky Harbour's chunk (#862): its biome, its kite raiders and storm puffs, its boss (the Golden Blimp holds the slot until the Storm Roc,
 * #1170) and level 9's ride (#1172).
 */
export const world: World = {
  biome: sky,
  enemies: { kiteRaider: KiteRaider, stormPuff: StormPuff },
  bosses: { goldenBlimp: GoldenBlimp },
  warmup: [...SKY_ENEMY_WARMUP, ...BLIMP_WARMUP],
>>>>>>> origin/main
  rides,
}
