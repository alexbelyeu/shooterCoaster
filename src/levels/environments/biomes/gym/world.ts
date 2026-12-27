import type { World } from '@/levels/environments/worlds'
import { worldMechanics } from '@/levels/levelMechanics'
import { gym } from '.'
import Climber from '@/entities/enemies/Climber'
import Rat from '@/entities/enemies/Rat'
import DustBunny from '@/entities/enemies/DustBunny'
import Lanternfly from '@/entities/enemies/Lanternfly'
import Medusa from '@/entities/bosses/Medusa'
import { chainLight } from './grimeShader'
import { rides } from './rides'
import { scores } from './scores'
import TrackSwitch from '@/track/TrackSwitch'
import { withPetrify } from '@/effects/petrifyShader'
import { GYM_ENEMY_WARMUP } from '@/entities/enemies/gymEnemyAssets'
import { STONE_WARMUP } from '@/entities/enemies/stoneAssets'
import { MEDUSA_WARMUP } from '@/entities/bosses/medusaAssets'
import { ambience } from './ambience'
import { gun } from './gun'
import { miss } from './miss'
import { scenery } from './scenery'
import { trick } from './trick'
import { nightSight } from './nightSight'
import { rareSight } from './rareSight'
import { champion } from './champion'
import { cues } from './cues'
import { car } from './car'
import { station } from './station'
import { showstopper } from '@/effects/worldDeathStyles/gym'

/** The gym world's chunk (#862): its biome, the enemies its levels spawn, its boss and its ride. */
export const world: World = {
  showstopper,
  gun,
  car,
  station,
  miss,
  trick,
  scenery,
  nightSight,
  chainLight,
  rareSight,
  champion,
  biome: gym,
  enemies: { climber: Climber, rat: Rat, dustBunny: DustBunny, lanternfly: Lanternfly },
  bosses: { medusa: Medusa },
  warmup: [...STONE_WARMUP, ...GYM_ENEMY_WARMUP, ...MEDUSA_WARMUP],
  ambience: (kit) => ({ ...ambience(kit), cues }),
  railShader: withPetrify,
  TrackSwitch,
  rides,
  scores,
  // Its levels' mechanics (#1726): every `mechanics/<id>.ts`, so a new one needs no line here.
  mechanics: worldMechanics(import.meta.glob(['./mechanics/*.ts', '!./mechanics/*.test.ts'], { import: 'mechanic', eager: true })),
}
