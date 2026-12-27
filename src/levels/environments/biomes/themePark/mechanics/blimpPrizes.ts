import type { LevelMechanic } from '@/levels/levelMechanics'
import PrizeBalloons from '../PrizeBalloons'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * The Golden Blimp's prize balloons (#2256, `biomes/themePark/prizeBalloons.hot.ts`): beaten, its hold bursts and they
     * stream up past the car to the soonest the run can end (`BLIMP_PRIZE`, in `maxScore`). Level 1's in place of the encore (#2695):
     * its tow sets the car down with 4 s left, and an encore needs those from the kill. Not in Boss Rush, whose stage ends on the kill.
     */
    blimpPrizes: true
  }
}

export const mechanic: LevelMechanic<'blimpPrizes'> = { Component: PrizeBalloons, notInBossRush: true }
