import type { World } from '@/levels/environments/worlds'
import { worldMechanics } from '@/levels/levelMechanics'
import { ocean } from '.'
import Shark from '@/entities/enemies/Shark'
import Jellyfish from '@/entities/enemies/Jellyfish'
import FlyingFish from '@/entities/enemies/FlyingFish'
import ShoalShimmer from '@/entities/enemies/ShoalShimmer'
import Kraken from '@/entities/bosses/Kraken'
import { rides } from './rides'
import { scores } from './scores'
import { OCEAN_ENEMY_WARMUP } from '@/entities/enemies/oceanEnemyAssets'
import { KRAKEN_WARMUP } from '@/entities/bosses/krakenAssets'
import { ambience } from './ambience'
import { gun } from './gun'
import { miss } from './miss'
import { scenery } from './scenery'
import { trick } from './trick'
import { nightSight } from './nightSight'
import { rareSight } from './rareSight'
import { champion } from './champion'
import { chainLight } from '../../shared/OceanWater'
import { cues } from './cues'
import { car } from './car'
import { station } from './station'
import { showstopper } from '@/effects/worldDeathStyles/ocean'

/** The ocean world's chunk (#862): its biome, the enemies its levels spawn, its boss and its ride. */
export const world: World = {
  showstopper,
  gun,
  car,
  station,
  miss,
  trick,
  scenery,
  nightSight,
  rareSight,
  champion,
  chainLight,
  biome: ocean,
  enemies: { shark: Shark, jellyfish: Jellyfish, flyingFish: FlyingFish },
  bosses: { kraken: Kraken },
  ShoalShimmer,
  warmup: [...OCEAN_ENEMY_WARMUP, ...KRAKEN_WARMUP],
  ambience: (kit) => ({ ...ambience(kit), cues }),
  rides,
  scores,
  // Its levels' mechanics (#1726): every `mechanics/<id>.ts`, so a new one needs no line here.
  mechanics: worldMechanics(import.meta.glob(['./mechanics/*.ts', '!./mechanics/*.test.ts'], { import: 'mechanic', eager: true })),
}
