import type { World } from '@/levels/environments/worlds'
import { worldMechanics } from '@/levels/levelMechanics'
import { arctic } from '.'
import { chainLight } from './snow'
import Snowman from '@/entities/enemies/Snowman'
import SnowmanScout from '@/entities/enemies/SnowmanScout'
import SnowmanBrute from '@/entities/enemies/SnowmanBrute'
import Skua from '@/entities/enemies/Skua'
import Yeti from '@/entities/bosses/Yeti'
import { rides } from './rides'
import { scores } from './scores'
import { ARCTIC_ENEMY_WARMUP } from '@/entities/enemies/arcticEnemyAssets'
import { BIRD_WARMUP } from '@/entities/enemies/birdEnemyAssets'
import { YETI_WARMUP } from '@/entities/bosses/yetiAssets'
import { ambience } from './ambience'
import { gun } from './gun'
import { car } from './car'
import { station } from './station'
import { miss } from './miss'
import { scenery } from './scenery'
import { trick } from './trick'
import { nightSight } from './nightSight'
import { rareSight } from './rareSight'
import { champion } from './champion'
import { cues } from './cues'
import { showstopper } from '@/effects/worldDeathStyles/arctic'

/** The arctic world's chunk (#862): its biome, the enemies its levels spawn, its boss and its ride. */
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
  biome: arctic,
  enemies: { snowman: Snowman, snowmanScout: SnowmanScout, snowmanBrute: SnowmanBrute, skua: Skua },
  bosses: { yeti: Yeti },
  warmup: [...ARCTIC_ENEMY_WARMUP, ...BIRD_WARMUP, ...YETI_WARMUP],
  ambience: (kit) => ({ ...ambience(kit), cues }),
  rides,
  scores,
  // Its levels' mechanics (#1726): every `mechanics/<id>.ts`, so a new one needs no line here.
  mechanics: worldMechanics(import.meta.glob(['./mechanics/*.ts', '!./mechanics/*.test.ts'], { import: 'mechanic', eager: true })),
}
