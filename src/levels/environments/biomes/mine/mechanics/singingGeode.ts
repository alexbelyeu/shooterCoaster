import type { LevelMechanic } from '@/levels/levelMechanics'
import SingingGeode from '../SingingGeode'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * Level 10's Singing Geode (#1413, `biomes/mine/singingGeode.ts`): its crystal, shot on the geode straight, pays
     * `GEODE_SINGS` (in `maxScore`), echoes through the cavern and calls the boss. Not in Boss Rush.
     */
    singingGeode: true
  }
}

export const mechanic: LevelMechanic<'singingGeode'> = { Component: SingingGeode, notInBossRush: true }
