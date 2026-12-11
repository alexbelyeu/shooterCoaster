import type { World } from '@/levels/environments/worlds'
import { desert } from '.'
import Crow from '@/entities/enemies/Crow'
import Scorpion from '@/entities/enemies/Scorpion'
import GiantScorpion from '@/entities/bosses/GiantScorpion'
import { rides } from './rides'
import { BIRD_WARMUP } from '@/entities/enemies/birdEnemyAssets'
import { DESERT_ENEMY_WARMUP } from '@/entities/enemies/desertEnemyAssets'
import { GIANT_SCORPION_WARMUP } from '@/entities/bosses/giantScorpionAssets'
import { ambience } from './ambience'

/** The desert world's chunk (#862): its biome, the enemies its levels spawn, its boss and its ride. */
export const world: World = {
  biome: desert,
  enemies: { crow: Crow, scorpion: Scorpion },
  bosses: { giantScorpion: GiantScorpion },
  warmup: [...BIRD_WARMUP, ...DESERT_ENEMY_WARMUP, ...GIANT_SCORPION_WARMUP],
  ambience,
  rides,
}
