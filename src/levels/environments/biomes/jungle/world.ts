// These imports stand in the order that gzips this chunk smallest: modules that read alike within gzip's 32 KB of each other (#2943).
import type { World } from '@/levels/environments/worlds'
import { worldMechanics } from '@/levels/levelMechanics'
import { BIRD_WARMUP } from '@/entities/enemies/birdEnemyAssets'
import { miss } from './miss'
import { rides } from './rides'
import { ambience } from './ambience'
import { chainLight } from './jungleShaders'
import { jungle } from '.'
import { station } from './station'
import { scenery } from './scenery'
import { nightSight } from './nightSight'
import { GUARDIAN_WARMUP } from '@/entities/bosses/guardianAssets'
import { champion } from './champion'
import { rareSight } from './rareSight'
import { showstopper } from '@/effects/worldDeathStyles/jungle'
import { JUNGLE_ENEMY_WARMUP } from '@/entities/enemies/jungleEnemyAssets'
import Snapjaw from '@/entities/enemies/Snapjaw'
import { car } from './car'
import Toucan from '@/entities/enemies/Toucan'
import { scores } from './scores'
import { gun } from './gun'
import TempleGuardian from '@/entities/bosses/TempleGuardian'
import TempleSpider from '@/entities/enemies/TempleSpider'
import { trick } from './trick'
import { cues } from './cues'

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
