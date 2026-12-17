import type { LevelMechanic } from '@/levels/levelMechanics'
import Mammoth from '../Mammoth'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * The Mammoth in the Glacier (#1383, `biomes/arctic/mammoth.ts`): the mammoth frozen in the helix's floor, shot free
     * on the approach, leads the car through the brutes; on the day ride; level 4 only.
     */
    mammoth: true
  }
}

export const mechanic: LevelMechanic<'mammoth'> = { Component: Mammoth, dayOnly: true, notInBossRush: true }
