import type { LevelMechanic } from '@/levels/levelMechanics'
import Creepers from '../Creepers'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * Overgrowth (#1415, `biomes/jungle/overgrowth.ts`): creepers grow across the rails, their knots targets; one left
     * snags the car. `maxScore` counts every one cut (`OVERGROWTH_BONUS`). Not in Boss Rush.
     */
    overgrowth: true
  }
}

export const mechanic: LevelMechanic<'overgrowth'> = { Component: Creepers, notInBossRush: true }
