import type { World } from '@/levels/environments/worlds'
import Toucan from '@/entities/enemies/Toucan'
import Snapjaw from '@/entities/enemies/Snapjaw'
import TempleSpider from '@/entities/enemies/TempleSpider'
import TempleGuardian from '@/entities/bosses/TempleGuardian'
import { jungle } from '.'
import { rides } from './rides'
import { BIRD_WARMUP } from '@/entities/enemies/birdEnemyAssets'
import { JUNGLE_ENEMY_WARMUP } from '@/entities/enemies/jungleEnemyAssets'
import { GUARDIAN_WARMUP } from '@/entities/bosses/guardianAssets'
import { ambience } from './ambience'

/**
 * Jungle Ruins's chunk (#862): its biome, its toucans, snapjaws (#1179) and temple spiders (#1195), its boss (the temple guardian, #1180)
 * and level 8's ride (#1009).
 */
export const world: World = {
  biome: jungle,
  enemies: { toucan: Toucan, snapjaw: Snapjaw, templeSpider: TempleSpider },
  bosses: { templeGuardian: TempleGuardian },
  warmup: [...BIRD_WARMUP, ...JUNGLE_ENEMY_WARMUP, ...GUARDIAN_WARMUP],
  ambience,
  rides,
}
