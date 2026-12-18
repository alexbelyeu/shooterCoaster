import type { LevelMechanic } from '@/levels/levelMechanics'
import RopeBridge from '../RopeBridge'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * Level 8's rope bridge (#1417, `biomes/jungle/ropeBridge.ts`) across the ravine beside the track's jump, whose booster
     * closes its cut. A level with a `bridge` wave lists it (LevelRegistry.test.ts). Not in Boss Rush.
     */
    ropeBridge: true
  }
}

export const mechanic: LevelMechanic<'ropeBridge'> = { Component: RopeBridge, notInBossRush: true }
