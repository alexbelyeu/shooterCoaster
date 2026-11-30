import type { World } from '@/levels/environments/worlds'
import Toucan from '@/entities/enemies/Toucan'
import Snapjaw from '@/entities/enemies/Snapjaw'
import TempleSpider from '@/entities/enemies/TempleSpider'
import GoldenBlimp from '@/entities/bosses/GoldenBlimp'
import { jungle } from '.'
import { rides } from './rides'

/**
 * Jungle Ruins's chunk (#862): its biome, its toucans, snapjaws (#1179) and temple spiders (#1195), its boss (the Golden Blimp holds the slot until the guardian, #869)
 * and level 8's ride (#1009).
 */
export const world: World = {
  biome: jungle,
  enemies: { toucan: Toucan, snapjaw: Snapjaw, templeSpider: TempleSpider },
  bosses: { goldenBlimp: GoldenBlimp },
  rides,
}
