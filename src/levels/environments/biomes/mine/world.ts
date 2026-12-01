import type { World } from '@/levels/environments/worlds'
import Bat from '@/entities/enemies/Bat'
import GoldenBlimp from '@/entities/bosses/GoldenBlimp'
import { MINE_ENEMY_WARMUP } from '@/entities/enemies/mineEnemyAssets'
import { BLIMP_WARMUP } from '@/entities/bosses/blimpAssets'
import { mine } from '.'
import { rides } from './rides'

/**
 * The Haunted Mine's chunk (#862): its biome, its bats, its boss (the Golden Blimp holds the slot until the Mine Wyrm,
 * #1171) and level 10's ride (#1184).
 */
export const world: World = {
  biome: mine,
  enemies: { bat: Bat },
  bosses: { goldenBlimp: GoldenBlimp },
  warmup: [...MINE_ENEMY_WARMUP, ...BLIMP_WARMUP],
  rides,
}
