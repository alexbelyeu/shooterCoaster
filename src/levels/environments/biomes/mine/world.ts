import type { World } from '@/levels/environments/worlds'
import { worldMechanics } from '@/levels/levelMechanics'
import Bat from '@/entities/enemies/Bat'
import GhostLantern from '@/entities/enemies/GhostLantern'
import SkeletonMiner from '@/entities/enemies/SkeletonMiner'
import MineWyrm from '@/entities/bosses/MineWyrm'
import { MINE_ENEMY_WARMUP } from '@/entities/enemies/mineEnemyAssets'
import { ECHO_FLARE } from './echoFlare'
import { WYRM_WARMUP } from '@/entities/bosses/wyrmAssets'
import { mine } from '.'
import { chainLight } from './mineMaterials'
import { rides } from './rides'
import { scores } from './scores'
import { ambience } from './ambience'
import { gun } from './gun'
import { car } from './car'
import { station } from './station'
import { miss } from './miss'
import { scenery } from './scenery'
import { trick } from './trick'
import { cues } from './cues'
import { champion } from './champion'
import { rareSight } from './rareSight'
import { showstopper } from '@/effects/worldDeathStyles/mine'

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
