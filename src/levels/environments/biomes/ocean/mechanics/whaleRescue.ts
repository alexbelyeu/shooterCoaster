import type { LevelMechanic } from '@/levels/levelMechanics'
import type { WhaleRescueSpec } from '../whaleRescue'
import NettedWhale from '../NettedWhale'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * Free the Whale (#1380, `biomes/ocean/whaleRescue.ts`): a whale netted beside the track's glass tunnel, where the spec
     * puts it, its four floats a bonus to shoot. In Boss Rush and on the Night Ride too.
     */
    whaleRescue: WhaleRescueSpec
  }
}

export const mechanic: LevelMechanic<'whaleRescue'> = { Component: NettedWhale }
