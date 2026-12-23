import type { LevelMechanic } from '@/levels/levelMechanics'
import SeaArch from '../SeaArch'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * Level 3's sea arch (#865): the stack rock its corkscrew threads, built with its ride (`OCEAN_SEA_ARCH`, `oceanLevel.ts`),
     * and the wreck its first lift climbs through (#2413, `wreck.ts`).
     * In Boss Rush and on the Night Ride too.
     */
    seaArch: true
  }
}

export const mechanic: LevelMechanic<'seaArch'> = { Component: SeaArch }
