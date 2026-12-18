import type { LevelMechanic } from '@/levels/levelMechanics'
import HighStriker from '../HighStriker'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * Ring the Bell (#1368): the park's High Striker beside the lift and the fireworks battery it fires over the drop
     * (`biomes/themePark/ringTheBell.ts`, placed on level 1's ride). Its shells are a bonus outside `maxScore`. Day ride only,
     * not in Boss Rush.
     */
    highStriker: true
  }
}

export const mechanic: LevelMechanic<'highStriker'> = { Component: HighStriker, dayOnly: true, notInBossRush: true }
