import type { World } from '@/levels/environments/worlds'
import KiteRaider from '@/entities/enemies/KiteRaider'
import StormPuff from '@/entities/enemies/StormPuff'
import StormRoc from '@/entities/bosses/StormRoc'
import BreakableRails, { buildTrackSpanGeometry } from '@/track/BreakableRails'
import { sky } from '.'
import { rides } from './rides'
import { SKY_ENEMY_WARMUP } from '@/entities/enemies/skyEnemyAssets'
import { STORM_ROC_WARMUP } from '@/entities/bosses/stormRocAssets'
import { ambience } from './ambience'

/**
 * Sky Harbour's chunk (#862): its biome, its kite raiders and storm puffs, its boss (the Kite Fortress, #1755) and
 * level 9's ride (#1172).
 */
export const world: World = {
  biome: sky,
  enemies: { kiteRaider: KiteRaider, stormPuff: StormPuff },
  bosses: { stormRoc: StormRoc },
  warmup: [...SKY_ENEMY_WARMUP, ...STORM_ROC_WARMUP],
  ambience,
  rides,
  breakableRails: { build: buildTrackSpanGeometry, Mount: BreakableRails },
}
