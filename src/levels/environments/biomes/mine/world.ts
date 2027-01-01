// These imports stand in the order that gzips this chunk smallest: modules that read alike within gzip's 32 KB of each other (#3328).
import type { World } from '@/levels/environments/worlds'
import { worldMechanics } from '@/levels/levelMechanics'
import { chainLight } from './mineMaterials'
import { showstopper } from '@/effects/worldDeathStyles/mine'
import { car } from './car'
import { gun } from './gun'
import { trick } from './trick'
import { rareSight } from './rareSight'
import { station } from './station'
import { MINE_ENEMY_WARMUP } from '@/entities/enemies/mineEnemyAssets'
import { mine } from '.'
import GhostLantern from '@/entities/enemies/GhostLantern'
import Bat from '@/entities/enemies/Bat'
import SkeletonMiner from '@/entities/enemies/SkeletonMiner'
import MineWyrm from '@/entities/bosses/MineWyrm'
import { cues } from './cues'
import { rides } from './rides'
import { ambience } from './ambience'
import { champion } from './champion'
import { ECHO_FLARE } from './echoFlare'
import { miss } from './miss'
import { scores } from './scores'
import { WYRM_WARMUP } from '@/entities/bosses/wyrmAssets'
import { scenery } from './scenery'

/**
 * The Haunted Mine's chunk (#862): its biome, its bats, ghost lanterns and skeleton miners, its boss (the Mine Wyrm, #1337) and level 10's ride (#1184).
 */
export const world: World = {
  showstopper,
  gun,
  car,
  station,
  miss,
  trick,
  scenery,
  rareSight,
  champion,
  chainLight,
  biome: mine,
  enemies: { bat: Bat, ghostLantern: GhostLantern, skeletonMiner: SkeletonMiner },
  bosses: { mineWyrm: MineWyrm },
  warmup: [...MINE_ENEMY_WARMUP, ...WYRM_WARMUP, ECHO_FLARE],
  ambience: (kit) => ({ ...ambience(kit), cues }),
  rides,
  scores,
  // Its levels' mechanics (#1726): every `mechanics/<id>.ts`, so a new one needs no line here.
  mechanics: worldMechanics(import.meta.glob(['./mechanics/*.ts', '!./mechanics/*.test.ts'], { import: 'mechanic', eager: true })),
}
