import type { World } from '@/levels/environments/worlds'
import { themePark } from '.'
import Balloon from '@/entities/enemies/Balloon'
import BalloonAnimal from '@/entities/enemies/BalloonAnimal'
import { PARK_ENEMY_WARMUP } from '@/entities/enemies/parkEnemyAssets'
import GoldenBlimp from '@/entities/bosses/GoldenBlimp'
import { BLIMP_WARMUP } from '@/entities/bosses/blimpAssets'

/** The themePark world's chunk (#862): its biome, the enemies its levels spawn and its boss. */
export const world: World = {
  biome: themePark,
  enemies: { balloon: Balloon, balloonAnimal: BalloonAnimal },
  bosses: { goldenBlimp: GoldenBlimp },
  warmup: [...PARK_ENEMY_WARMUP, ...BLIMP_WARMUP],
}
