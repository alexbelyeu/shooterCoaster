// These imports stand in the order that gzips this chunk smallest: modules that read alike within gzip's 32 KB of each other (#3328).
import type { World } from '@/levels/environments/worlds'
import { worldMechanics } from '@/levels/levelMechanics'
import { city } from '.'
import { ambience } from './ambience'
import { cues } from './cues'
import { CITY_ENEMY_WARMUP } from '@/entities/enemies/cityEnemyAssets'
import { gun } from './gun'
import { car } from './car'
import { chainLight } from './chainLight'
import { scores } from './scores'
import { station } from './station'
import { scenery } from './scenery'
import HoverDrone from '@/entities/enemies/HoverDrone'
import { showstopper } from '@/effects/worldDeathStyles/city'
import { trick } from './trick'
import { miss } from './miss'
import { HELICOPTER_WARMUP } from '@/entities/bosses/helicopterAssets'
import { champion } from './champion'
import { rareSight } from './rareSight'
import Helicopter from '@/entities/bosses/Helicopter'
import { rides } from './rides'
import BillboardBot from '@/entities/enemies/BillboardBot'
import RepairDrone from '@/entities/enemies/RepairDrone'

/** The city world's chunk (#862): its biome, the enemies its levels spawn and its boss, and level 7's ride (#871, #960). */
export const world: World = {
  showstopper,
  car,
  station,
  gun,
  miss,
  trick,
  scenery,
  rareSight,
  champion,
  chainLight,
  biome: city,
  enemies: { hoverDrone: HoverDrone, billboardBot: BillboardBot, repairDrone: RepairDrone },
  bosses: { helicopter: Helicopter },
  warmup: [...CITY_ENEMY_WARMUP, ...HELICOPTER_WARMUP],
  ambience: (kit) => ({ ...ambience(kit), cues }),
  rides,
  scores,
  // Its levels' mechanics (#1726): every `mechanics/<id>.ts`, so a new one needs no line here.
  mechanics: worldMechanics(import.meta.glob(['./mechanics/*.ts', '!./mechanics/*.test.ts'], { import: 'mechanic', eager: true })),
}
