import type { World } from '@/levels/environments/worlds'
import { worldMechanics } from '@/levels/levelMechanics'
import KiteRaider from '@/entities/enemies/KiteRaider'
import StormPuff from '@/entities/enemies/StormPuff'
import SkyManta from '@/entities/enemies/SkyManta'
import StormRoc from '@/entities/bosses/StormRoc'
import BreakableRails, { buildTrackSpanGeometry } from '@/track/BreakableRails'
import { sky } from '.'
import { chainLight } from './beams'
import { rides } from './rides'
import { scores } from './scores'
import { SKY_ENEMY_WARMUP } from '@/entities/enemies/skyEnemyAssets'
import { STORM_ROC_WARMUP } from '@/entities/bosses/stormRocAssets'
import { ambience } from './ambience'
import { car } from './car'
import { station } from './station'
import { gun } from './gun'
import { miss } from './miss'
import { trick } from './trick'
import { scenery } from './scenery'
import { nightSight } from './nightSight'
import { rareSight } from './rareSight'
import { champion } from './champion'
import { cues } from './cues'
import { showstopper } from '@/effects/worldDeathStyles/sky'

/**
 * Sky Harbour's chunk (#862): its biome, its kite raiders, storm puffs and sky mantas (#1344), its boss (the Kite Fortress, #1755) and
 * level 9's ride (#1172).
 */
export const world: World = {
  showstopper,
  car,
  station,
  gun,
  miss,
  trick,
  scenery,
  nightSight,
  chainLight,
  biome: sky,
  enemies: { kiteRaider: KiteRaider, stormPuff: StormPuff, skyManta: SkyManta },
  bosses: { stormRoc: StormRoc },
  warmup: [...SKY_ENEMY_WARMUP, ...STORM_ROC_WARMUP],
  ambience: (kit) => ({ ...ambience(kit), cues }),
  rides,
  scores,
  rareSight,
  champion,
  breakableRails: { build: buildTrackSpanGeometry, Mount: BreakableRails },
  // Its levels' mechanics (#1726): every `mechanics/<id>.ts`, so a new one needs no line here.
  mechanics: worldMechanics(import.meta.glob(['./mechanics/*.ts', '!./mechanics/*.test.ts'], { import: 'mechanic', eager: true })),
}
