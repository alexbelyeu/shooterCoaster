import type { LevelMechanic } from '@/levels/levelMechanics'
import { SlipTheMoorings } from '../Moorings'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * Sky Harbour's Slip the Moorings (#1399, `biomes/sky/airshipRelease.ts`): three shackles tie the airship to its mast;
     * shot, it drifts over the helix and drops its cargo crates, and its raiders bail out (`mooringsMaxScore`). Not in Boss
     * Rush, where Sky's Features moors the ship alone.
     */
    moorings: true
  }
}

export const mechanic: LevelMechanic<'moorings'> = { Component: SlipTheMoorings, notInBossRush: true }
