import type { World } from '@/levels/environments/worlds'
import Bat from '@/entities/enemies/Bat'
import GhostLantern from '@/entities/enemies/GhostLantern'
import SkeletonMiner from '@/entities/enemies/SkeletonMiner'
import GoldenBlimp from '@/entities/bosses/GoldenBlimp'
import { MINE_ENEMY_WARMUP } from '@/entities/enemies/mineEnemyAssets'
import { ECHO_RING } from './echoRing'
import { BLIMP_WARMUP } from '@/entities/bosses/blimpAssets'
import { mine } from '.'
import { rides } from './rides'
import { ambience } from './ambience'

/**
 * The Haunted Mine's chunk (#862): its biome, its bats, ghost lanterns and skeleton miners, its boss (the Golden Blimp holds the slot until the Mine Wyrm,
 * #1171) and level 10's ride (#1184).
 */
export const world: World = {
  biome: mine,
  enemies: { bat: Bat, ghostLantern: GhostLantern, skeletonMiner: SkeletonMiner },
  bosses: { goldenBlimp: GoldenBlimp },
  warmup: [...MINE_ENEMY_WARMUP, ...BLIMP_WARMUP, ECHO_RING],
  ambience,
  rides,
}
