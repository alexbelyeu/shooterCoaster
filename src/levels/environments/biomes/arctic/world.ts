// These imports stand in the order that gzips this chunk smallest: modules that read alike within gzip's 32 KB of each other (#2943).
import type { World } from '@/levels/environments/worlds'
import { worldMechanics } from '@/levels/levelMechanics'
import { BIRD_WARMUP } from '@/entities/enemies/birdEnemyAssets'
import { showstopper } from '@/effects/worldDeathStyles/arctic'
import { miss } from './miss'
import { car } from './car'
import { station } from './station'
import { champion } from './champion'
import { rareSight } from './rareSight'
import { nightSight } from './nightSight'
import { YETI_WARMUP } from '@/entities/bosses/yetiAssets'
import { scenery } from './scenery'
import { chainLight } from './snow'
import { scores } from './scores'
import { trick } from './trick'
import Skua from '@/entities/enemies/Skua'
import { ARCTIC_ENEMY_WARMUP } from '@/entities/enemies/arcticEnemyAssets'
import { arctic } from '.'
import { gun } from './gun'
import { ambience } from './ambience'
import { cues } from './cues'
import { rides } from './rides'
import SnowmanScout from '@/entities/enemies/SnowmanScout'
import Yeti from '@/entities/bosses/Yeti'
import SnowmanBrute from '@/entities/enemies/SnowmanBrute'
import Snowman from '@/entities/enemies/Snowman'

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
