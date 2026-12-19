import type { LevelMechanic } from '@/levels/levelMechanics'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * Level 10's Ghost Shift (#1411, `biomes/mine/ghostShift.ts`): the cavern's dead lanterns and machines start as the car
     * enters it, dark from there to the end. The mine's Features draw it (`mechanics.ghostShift`); not in Boss Rush.
     */
    ghostShift: true
  }
}

/** No scene of its own: the cavern's lanterns and machines are in the mine's Features, which read this config. */
export const mechanic: LevelMechanic<'ghostShift'> = { Component: () => null, notInBossRush: true }
