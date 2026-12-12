import type { World } from '@/levels/environments/worlds'
import { ocean } from '.'
import Shark from '@/entities/enemies/Shark'
import Jellyfish from '@/entities/enemies/Jellyfish'
import FlyingFish from '@/entities/enemies/FlyingFish'
import Kraken from '@/entities/bosses/Kraken'
import { rides } from './rides'
import { OCEAN_ENEMY_WARMUP } from '@/entities/enemies/oceanEnemyAssets'
import { KRAKEN_WARMUP } from '@/entities/bosses/krakenAssets'
import { ambience } from './ambience'

/** The ocean world's chunk (#862): its biome, the enemies its levels spawn, its boss and its ride. */
export const world: World = {
  biome: ocean,
  enemies: { shark: Shark, jellyfish: Jellyfish, flyingFish: FlyingFish },
  bosses: { kraken: Kraken },
  warmup: [...OCEAN_ENEMY_WARMUP, ...KRAKEN_WARMUP],
  ambience,
  rides,
}
