import type { World } from '@/levels/environments/worlds'
import Balloon from '@/entities/enemies/Balloon'
import Crow from '@/entities/enemies/Crow'
import { BIRD_WARMUP } from '@/entities/enemies/birdEnemyAssets'
import { __BIOME__ } from '.'
import { ambience } from './ambience'

/**
 * __NAME__'s chunk (#862): its biome, the starter roster's enemies and what ShaderWarmup compiles for them (#1188). Each enemy and the
 * boss its level gains goes here too, with its asset module's `*_WARMUP` in `warmup` (a module only this world uses is its own file).
 */
export const world: World = {
  biome: __BIOME__,
  enemies: { balloon: Balloon, crow: Crow },
  bosses: {},
  warmup: [...BIRD_WARMUP],
  ambience,
}
