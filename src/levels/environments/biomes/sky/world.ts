// These imports stand in the order that gzips this chunk smallest: modules that read alike within gzip's 32 KB of each other (#2943).
import type { World } from '@/levels/environments/worlds'
import { rides } from './rides'
import { showstopper } from '@/effects/worldDeathStyles/sky'
import { car } from './car'
import { station } from './station'
import { SKY_ENEMY_WARMUP } from '@/entities/enemies/skyEnemyAssets'
import { nightSight } from './nightSight'
import { champion } from './champion'
import { rareSight } from './rareSight'
import { sky } from '.'
import { scenery } from './scenery'
import StormRoc from '@/entities/bosses/StormRoc'
import { mechanics } from './skyMechanics'
import { STORM_ROC_WARMUP } from '@/entities/bosses/stormRocAssets'
import SkyManta from '@/entities/enemies/SkyManta'
import StormPuff from '@/entities/enemies/StormPuff'
import { gun } from './gun'
import { scores } from './scores'
import { cues } from './cues'
import { miss } from './miss'
import { ambience } from './ambience'
import { trick } from './trick'
import KiteRaider from '@/entities/enemies/KiteRaider'
import BreakableRails, { buildTrackSpanGeometry } from '@/track/BreakableRails'
import { chainLight } from './beams'

/**
 * Sky Harbour's chunk (#862): its biome, its kite raiders, storm puffs and sky mantas (#1344), its boss (the Kite Fortress, #1755) and
 * level 9's ride (#1172).
 * Its properties too stand in the order that gzips smallest (#3328).
 */
export const world: World = {
  trick,
  miss,
  gun,
  mechanics,
  car,
  station,
  scenery,
  warmup: [...SKY_ENEMY_WARMUP, ...STORM_ROC_WARMUP],
  bosses: { stormRoc: StormRoc },
  showstopper,
  biome: sky,
  champion,
  ambience: (kit) => ({ ...ambience(kit), cues }),
  rareSight,
  nightSight,
  chainLight,
  breakableRails: { build: buildTrackSpanGeometry, Mount: BreakableRails },
  enemies: { kiteRaider: KiteRaider, stormPuff: StormPuff, skyManta: SkyManta },
  rides,
  scores,
}
