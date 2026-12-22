import type { LevelMechanic } from '@/levels/levelMechanics'
import PrizeBalloons from '../PrizeBalloons'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * The Golden Blimp's prize balloons (#2256, `biomes/themePark/prizeBalloons.hot.ts`): beaten, its hold bursts and they
     * stream up past the car to the soonest the run can end (`BLIMP_PRIZE`, in `maxScore`). Not in Boss Rush, whose stage ends on the kill.
     */
    blimpPrizes: true
  }
}

export const mechanic: LevelMechanic<'blimpPrizes'> = { Component: PrizeBalloons, notInBossRush: true }
