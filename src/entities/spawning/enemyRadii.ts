import type { EnemyType } from '@/types/level'
import { FIRE_IMP_HIT_RADIUS } from '../enemies/fireImpHop.hot'

/** Each enemy's hit radius at scale 1 (`EnemyEntry.radius`; a wave's `scale` multiplies it). */
export const ENEMY_RADII: Record<EnemyType, number> = {
  balloon: 45,
  crow: 65,
  toucan: 70,
  snapjaw: 60,
  templeSpider: 60,
  skua: 66,
  scorpion: 55,
  shark: 50,
  jellyfish: 40,
  flyingFish: 35,
  snowman: 150,
  snowmanScout: 105,
  snowmanBrute: 180,
  emberWisp: 35,
  lavaGolem: 130,
  fireImp: FIRE_IMP_HIT_RADIUS,
  infernalDrake: 200,
  climber: 50,
  rat: 50,
  dustBunny: 45,
  lanternfly: 65,
  hoverDrone: 55,
  billboardBot: 55,
  kiteRaider: 60,
  bat: 55,
  ghostLantern: 50,
  skeletonMiner: 45,
  stormPuff: 50,
}
