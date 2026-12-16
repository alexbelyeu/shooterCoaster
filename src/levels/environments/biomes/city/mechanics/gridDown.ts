import type { LevelMechanic } from '@/levels/levelMechanics'
import GridDown from '../GridDown'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * A city level's Grid Down (#1406, `biomes/city/grid.ts`): the blackout that rolls across the city from the airtime
     * crest and comes back on when the boss falls. In Boss Rush and on the Night Ride too.
     */
    gridDown: true
  }
}

export const mechanic: LevelMechanic<'gridDown'> = { Component: GridDown }
