import { PARK_ENEMY_WARMUP } from '@/entities/enemies/parkEnemyAssets'
import type { World } from '@/levels/environments/worlds'
import { worldMechanics } from '@/levels/levelMechanics'
import { themePark } from '.'
import Balloon from '@/entities/enemies/Balloon'
import BalloonAnimal from '@/entities/enemies/BalloonAnimal'
import GoldenBlimp from '@/entities/bosses/GoldenBlimp'
import TowCarrier from '@/entities/bosses/TowCarrier'
import { BLIMP_WARMUP } from '@/entities/bosses/blimpAssets'
import MirrorMaze from '@/track/MirrorMaze'

/** The themePark world's chunk (#862): its biome, the enemies its levels spawn, its boss, the blimp that carries the car over level 1's tow without it and the Hall of Mirrors' maze. */
export const world: World = {
  biome: themePark,
  enemies: { balloon: Balloon, balloonAnimal: BalloonAnimal },
  bosses: { goldenBlimp: GoldenBlimp },
  towCarrier: TowCarrier,
  warmup: [...PARK_ENEMY_WARMUP, ...BLIMP_WARMUP],
  MirrorMaze,
  // Its levels' mechanics (#1726): every `mechanics/<id>.ts`, so a new one needs no line here.
  mechanics: worldMechanics(import.meta.glob(['./mechanics/*.ts', '!./mechanics/*.test.ts'], { import: 'mechanic', eager: true })),
}
