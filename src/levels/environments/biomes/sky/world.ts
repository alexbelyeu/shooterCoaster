// These imports stand in the order that gzips this chunk smallest: modules that read alike within gzip's 32 KB of each other (#2943).
import type { World } from '@/levels/environments/worlds'
import { worldMechanics } from '@/levels/levelMechanics'
import { STORM_ROC_WARMUP } from '@/entities/bosses/stormRocAssets'
import { sky } from '.'
import StormRoc from '@/entities/bosses/StormRoc'
import { gun } from './gun'
import { scenery } from './scenery'
import { scores } from './scores'
import { champion } from './champion'
import { trick } from './trick'
import { miss } from './miss'
import { nightSight } from './nightSight'
import BreakableRails, { buildTrackSpanGeometry } from '@/track/BreakableRails'
import { rareSight } from './rareSight'
import { station } from './station'
import { showstopper } from '@/effects/worldDeathStyles/sky'
import { chainLight } from './beams'
import { car } from './car'
import StormPuff from '@/entities/enemies/StormPuff'
import { SKY_ENEMY_WARMUP } from '@/entities/enemies/skyEnemyAssets'
import { cues } from './cues'
import { ambience } from './ambience'
import SkyManta from '@/entities/enemies/SkyManta'
import { rides } from './rides'
import KiteRaider from '@/entities/enemies/KiteRaider'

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
