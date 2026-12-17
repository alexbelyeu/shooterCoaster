import type { LevelMechanic } from '@/levels/levelMechanics'
import Overflow from '../Overflow'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * A volcanic level's Overflow (#1386, `biomes/volcanic/overflow.ts`): after its plug blows, the lava rises over the
     * plain round the rails, the trees catch and the enemies stand in it (`volcanic.standOn`). Not in Boss Rush.
     */
    overflow: true
  }
}

export const mechanic: LevelMechanic<'overflow'> = { Component: Overflow, notInBossRush: true }
