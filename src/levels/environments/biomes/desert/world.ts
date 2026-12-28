import type { World } from '@/levels/environments/worlds'
import { worldMechanics } from '@/levels/levelMechanics'
import { desert } from '.'
import Crow from '@/entities/enemies/Crow'
import Scorpion from '@/entities/enemies/Scorpion'
import GiantScorpion from '@/entities/bosses/GiantScorpion'
import { rides } from './rides'
import { scores } from './scores'
import { BIRD_WARMUP } from '@/entities/enemies/birdEnemyAssets'
import { DESERT_ENEMY_WARMUP } from '@/entities/enemies/desertEnemyAssets'
import { GIANT_SCORPION_WARMUP } from '@/entities/bosses/giantScorpionAssets'
import { ambience } from './ambience'
import { car } from './car'
import { station } from './station'
import { gun } from './gun'
import { miss } from './miss'
import { scenery } from './scenery'
import { trick } from './trick'
import { nightSight } from './nightSight'
import { rareSight } from './rareSight'
import { champion } from './champion'
import { chainLight } from './chainLight'
import { cues } from './cues'
import { showstopper } from '@/effects/worldDeathStyles/desert'

/** The desert world's chunk (#862): its biome, the enemies its levels spawn, its boss and its ride. */
export const world: World = {
  showstopper,
  car,
  station,
  gun,
  miss,
  trick,
  scenery,
  nightSight,
  rareSight,
  champion,
  chainLight,
  biome: desert,
  enemies: { crow: Crow, scorpion: Scorpion },
  bosses: { giantScorpion: GiantScorpion },
  warmup: [...BIRD_WARMUP, ...DESERT_ENEMY_WARMUP, ...GIANT_SCORPION_WARMUP],
  ambience: (kit) => ({ ...ambience(kit), cues }),
  rides,
  scores,
  // Its levels' mechanics (#1726): every `mechanics/<id>.ts`, so a new one needs no line here.
  mechanics: worldMechanics(import.meta.glob(['./mechanics/*.ts', '!./mechanics/*.test.ts'], { import: 'mechanic', eager: true })),
}
