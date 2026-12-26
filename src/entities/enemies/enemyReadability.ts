import { BASE_VERTICAL_FOV } from '@/track/cameraFov.hot'
import type { EnemyType } from '@/types/level'

/** Each enemy's smallest typical on-screen extent in world units after its model scale: what the player has to resolve. */
export const ENEMY_SILHOUETTE: Record<EnemyType | 'goldenBalloon', number> = {
  balloon: 60, // sphere r=30
  balloonAnimal: 140, // the dog, nose to tail
  goldenBalloon: 60,
  crow: 64, // body ~72 long, wings span ~180 when open
  toucan: 72, // body and bill ~92 long, the crow's wings
  snapjaw: 60, // x9: ~85 tall, its open head ~40 across
  templeSpider: 62, // x8: ~100 across its splayed legs, its body ~55 long; lies on its wall, face-on to the ride
  skua: 66, // body and bill ~80 long, wings span ~220 when open
  scorpion: 48, // body ~52 long x 24 wide, plus tail
  shark: 60, // r=2.8 x10 wide, ~120 long
  jellyfish: 42, // dome r=3 x7
  flyingFish: 40, // body ~44 long, wings ~88
  snowman: 65, // 1.3x the base model: 52 wide x 94 tall
  snowmanScout: 48, // 0.9x the base model
  snowmanBrute: 90, // 1.8x the base model
  emberWisp: 48, // teardrop core ~6 wide x8, ribbons above
  lavaGolem: 108, // ~15 wide x9 at the shoulders, ~175 tall on its legs
  fireImp: 52, // 5.4 wide x8, ~70 tall to the horn tips
  infernalDrake: 140, // body ~7 x20, wings far wider
  climber: 40, // ~25 wide x58 tall, arms up; its back and helmet face the ride
  rat: 44, // the x9 figure (~48 long, plus a ~40 tail), kept at x12 (#2775): the pacing gate counts by it
  dustBunny: 46, // the x8 figure (a ball r=2.4 plus tufts), kept at x10 (#2775)
  hoverDrone: 50, // x9: a ~40-wide puck, rotor rings ~60 across
  billboardBot: 52, // x8: a sign ~52 wide on legs, ~60 tall
  repairDrone: 40, // x7: a ~25-wide body between rotor rings ~55 across, its arm ~30 down
  kiteRaider: 90, // x8: a sail ~67 across, ~150 tall from its top to the raider's boots
  bat: 90, // x12: wings ~140 across, a body ~45 tall
  ghostLantern: 44, // x10: ~24 wide, ~58 tall from its wisp's tip to the flame's
  skeletonMiner: 40, // a cart ~22 long x17 tall, the skeleton to ~40 over the rail
  skyManta: 154, // x11: wings ~157 across, a body ~51 long and its tail ~70 behind
  stormPuff: 64, // x8: a cloud ~80 across, ~50 tall, its bolt below
  lanternfly: 52, // the x7 figure (a ~67-long wedge, ~105 across open), kept at x12 (#2141, #2775): x12 would widen where swarms land
}

/** Px at 1280x720 an enemy must reach during the ride; `READABLE_PX` in e2e/smokeConfig.mjs mirrors it. */
export const MIN_ENEMY_PX = 12
/** Reference viewport height + vertical FOV (the coaster camera's base). */
export const REFERENCE_VIEWPORT_H = 720
export const REFERENCE_FOV_DEG = BASE_VERTICAL_FOV
const REFERENCE_HALF_TAN = Math.tan((REFERENCE_FOV_DEG * Math.PI) / 360)

/** Projected size in px of `worldSize` at `distance` for the given viewport/FOV. */
export function projectedPx(
  worldSize: number,
  distance: number,
  viewportH = REFERENCE_VIEWPORT_H,
  fovDeg = REFERENCE_FOV_DEG,
): number {
  const halfTan = Math.tan((fovDeg * Math.PI) / 360)
  return (worldSize * viewportH) / (2 * halfTan * Math.max(distance, 1e-3))
}

/** An enemy placed, and kept, nearer than `MIN_ENEMY_PX` asks: a bat is thin wings, and one smaller than this is a speck (#2324). */
const BAT_READS_FROM_PX = 18

/** Farthest camera distance at which this enemy still reads: ≥ `MIN_ENEMY_PX` (18 px for a bat, `BAT_READS_FROM_PX`) on the reference viewport. */
export function maxReadableDistance(type: EnemyType | 'goldenBalloon'): number {
  return (ENEMY_SILHOUETTE[type] * REFERENCE_VIEWPORT_H) / (2 * REFERENCE_HALF_TAN * (type === 'bat' ? BAT_READS_FROM_PX : MIN_ENEMY_PX))
}

/**
 * The share of its size Small Game (#2566) draws and hits an enemy at, `scale` being its own: `least`, held up from where that
 * would no longer read (14 px on an 844 px tall phone, and a little over), so none is a speck where a full-size one isn't.
 * `zoom` is the camera's 1 / tan(half its vertical FOV), its projection matrix's sixth element: an upright phone's is far wider than the reference.
 */
export function smallShare(type: EnemyType, scale: number, least: number, distance: number, zoom: number): number {
  return Math.min(1, Math.max(least, (1.05 * distance) / (scale * zoom * REFERENCE_HALF_TAN * maxReadableDistance(type))))
}
