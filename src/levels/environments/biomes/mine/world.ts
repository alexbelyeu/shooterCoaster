import type { World } from '@/levels/environments/worlds'
import Bat from '@/entities/enemies/Bat'
import GhostLantern from '@/entities/enemies/GhostLantern'
import SkeletonMiner from '@/entities/enemies/SkeletonMiner'
import MineWyrm from '@/entities/bosses/MineWyrm'
import { MINE_ENEMY_WARMUP } from '@/entities/enemies/mineEnemyAssets'
import { ECHO_FLARE } from './echoFlare'
import { WYRM_WARMUP } from '@/entities/bosses/wyrmAssets'
import { mine } from '.'
import { rides } from './rides'
import { ambience } from './ambience'

/**
 * The Haunted Mine's chunk (#862): its biome, its bats, ghost lanterns and skeleton miners, its boss (the Mine Wyrm, #1337) and level 10's ride (#1184).
 */
export const world: World = {
  biome: mine,
  enemies: { bat: Bat, ghostLantern: GhostLantern, skeletonMiner: SkeletonMiner },
  bosses: { mineWyrm: MineWyrm },
  warmup: [...MINE_ENEMY_WARMUP, ...WYRM_WARMUP, ECHO_FLARE],
  ambience,
  rides,
}
