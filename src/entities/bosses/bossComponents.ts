import type { ComponentType } from 'react'
import type { BossType } from '@/types/level'
import type { BossProps } from './BossBase'
import GiantScorpion from './GiantScorpion'
import GoldenBlimp from './GoldenBlimp'
import Helicopter from './Helicopter'
import Kraken from './Kraken'
import MagmaTitan from './MagmaTitan'
import MineWyrm from './MineWyrm'
import Medusa from './Medusa'
import StormRoc from './StormRoc'
import TempleGuardian from './TempleGuardian'
import Yeti from './Yeti'

/** Every boss's component, for the turntable (`src/dev/turntable/`); the game mounts a boss from its world chunk (`levels/environments/worlds.ts`). */
export const BOSS_COMPONENTS: Record<BossType, ComponentType<BossProps>> = {
  goldenBlimp: GoldenBlimp,
  kraken: Kraken,
  giantScorpion: GiantScorpion,
  yeti: Yeti,
  magmaTitan: MagmaTitan,
  medusa: Medusa,
  helicopter: Helicopter,
  stormRoc: StormRoc,
  templeGuardian: TempleGuardian,
  mineWyrm: MineWyrm,
}
