import type { LevelMechanic } from '@/levels/levelMechanics'
import ShelfBreak from '../ShelfBreak'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * An arctic level's shelf break (#1384, `biomes/arctic/shelfBreak.ts`): at the airtime crest the ice shelf cracks into
     * floes and black water for the rest of the run, and the enemies stand among them (`arctic.standOn`). In Boss Rush too.
     */
    shelfBreak: true
  }
}

export const mechanic: LevelMechanic<'shelfBreak'> = { Component: ShelfBreak }
