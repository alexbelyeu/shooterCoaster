import type { World } from '@/levels/environments/worlds'
import { themePark } from '.'
import Balloon from '@/entities/enemies/Balloon'
import GoldenBlimp from '@/entities/bosses/GoldenBlimp'
import TowCarrier from '@/entities/bosses/TowCarrier'
import { BLIMP_WARMUP } from '@/entities/bosses/blimpAssets'

/** The themePark world's chunk (#862): its biome, the enemies its levels spawn and its boss, and the blimp that carries the car over level 1's tow without it. */
export const world: World = {
  biome: themePark,
  enemies: { balloon: Balloon },
  bosses: { goldenBlimp: GoldenBlimp },
  towCarrier: TowCarrier,
  warmup: [...BLIMP_WARMUP],
}
