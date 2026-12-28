import type { World } from '@/levels/environments/worlds'
import { worldMechanics } from '@/levels/levelMechanics'
import { volcanic } from '.'
import EmberWisp from '@/entities/enemies/EmberWisp'
import LavaGolem from '@/entities/enemies/LavaGolem'
import FireImp from '@/entities/enemies/FireImp'
import InfernalDrake from '@/entities/enemies/InfernalDrake'
import MagmaTitan from '@/entities/bosses/MagmaTitan'
import { chainLight } from './magmaGlsl'
import { rides } from './rides'
import { scores } from './scores'
import { INFERNO_ENEMY_WARMUP } from '@/entities/enemies/infernoEnemyAssets'
import { DRAKE_ROAR_WARMUP } from '@/entities/enemies/drakeRoar'
import { TITAN_WARMUP } from '@/entities/bosses/titanAssets'
import { ambience } from './ambience'
import { car } from './car'
import { gun } from './gun'
import { station } from './station'
import { miss } from './miss'
import { scenery } from './scenery'
import { trick } from './trick'
import { nightSight } from './nightSight'
import { champion } from './champion'
import { rareSight } from './rareSight'
import { cues } from './cues'
import { showstopper } from '@/effects/worldDeathStyles/volcanic'

/** The volcanic world's chunk (#862): its biome, the enemies its levels spawn, its boss and its ride. */
export const world: World = {
  showstopper,
  car,
  gun,
  station,
  miss,
  trick,
  scenery,
  nightSight,
  chainLight,
  biome: volcanic,
  enemies: { emberWisp: EmberWisp, lavaGolem: LavaGolem, fireImp: FireImp, infernalDrake: InfernalDrake },
  bosses: { magmaTitan: MagmaTitan },
  warmup: [...INFERNO_ENEMY_WARMUP, ...DRAKE_ROAR_WARMUP, ...TITAN_WARMUP],
  ambience: (kit) => ({ ...ambience(kit), cues }),
  rides,
  scores,
  rareSight,
  champion,
  // Its levels' mechanics (#1726): every `mechanics/<id>.ts`, so a new one needs no line here.
  mechanics: worldMechanics(import.meta.glob(['./mechanics/*.ts', '!./mechanics/*.test.ts'], { import: 'mechanic', eager: true })),
}
