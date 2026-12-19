import type { LevelMechanic } from '@/levels/levelMechanics'
import type { MaelstromSpec } from '@/types/level'
import Maelstrom from '../Maelstrom'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * An ocean level's Maelstrom (#1378, `biomes/ocean/maelstrom.ts`): the whirlpool that opens in the sea mid-run, the
     * Kraken's first tentacle rising out of its eye. In Boss Rush and on the Night Ride too.
     */
    maelstrom: MaelstromSpec
  }
}

export const mechanic: LevelMechanic<'maelstrom'> = { Component: Maelstrom }
