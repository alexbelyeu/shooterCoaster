import type { LevelMechanic } from '@/levels/levelMechanics'
import Haboob from '../Haboob'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * A desert level's haboob (#1363, `biomes/desert/haboob.hot.ts`): the dust wall in front of its sandstorm wave and the
     * dusk it leaves, timed from that wave (the level needs one, `LevelRegistry.test.ts`). In Boss Rush (which starts in its
     * dusk) and on the Night Ride (the dusk, no wall) too.
     */
    haboob: true
  }
}

export const mechanic: LevelMechanic<'haboob'> = { Component: Haboob }
