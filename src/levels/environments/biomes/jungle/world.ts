import type { World } from '@/levels/environments/worlds'
import { worldMechanics } from '@/levels/levelMechanics'
import Toucan from '@/entities/enemies/Toucan'
import Snapjaw from '@/entities/enemies/Snapjaw'
import TempleSpider from '@/entities/enemies/TempleSpider'
import TempleGuardian from '@/entities/bosses/TempleGuardian'
import { jungle } from '.'
import { chainLight } from './jungleShaders'
import { rides } from './rides'
import { scores } from './scores'
import { BIRD_WARMUP } from '@/entities/enemies/birdEnemyAssets'
import { JUNGLE_ENEMY_WARMUP } from '@/entities/enemies/jungleEnemyAssets'
import { GUARDIAN_WARMUP } from '@/entities/bosses/guardianAssets'
import { ambience } from './ambience'
import { gun } from './gun'
import { station } from './station'
import { miss } from './miss'
import { scenery } from './scenery'
import { trick } from './trick'
import { nightSight } from './nightSight'
import { rareSight } from './rareSight'
import { cues } from './cues'
import { car } from './car'
import { champion } from './champion'
import { showstopper } from '@/effects/worldDeathStyles/jungle'

/**
 * Jungle Ruins's chunk (#862): its biome, its toucans, snapjaws (#1179) and temple spiders (#1195), its boss (the temple guardian, #1180)
 * and level 8's ride (#1009).
 */
export const world: World = {
  showstopper,
  gun,
  car,
  champion,
  station,
  miss,
  trick,
  scenery,
  nightSight,
  chainLight,
  biome: jungle,
  enemies: { toucan: Toucan, snapjaw: Snapjaw, templeSpider: TempleSpider },
  bosses: { templeGuardian: TempleGuardian },
  warmup: [...BIRD_WARMUP, ...JUNGLE_ENEMY_WARMUP, ...GUARDIAN_WARMUP],
  ambience: (kit) => ({ ...ambience(kit), cues }),
  rides,
  scores,
  rareSight,
  // Its levels' mechanics (#1726): every `mechanics/<id>.ts`, so a new one needs no line here.
  mechanics: worldMechanics(import.meta.glob(['./mechanics/*.ts', '!./mechanics/*.test.ts'], { import: 'mechanic', eager: true })),
}
