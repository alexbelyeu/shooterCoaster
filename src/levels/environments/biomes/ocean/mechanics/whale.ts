import type { LevelMechanic } from '@/levels/levelMechanics'
import type { WhaleBreachSpec } from '@/types/level'
import Whale from '../Whale'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * An ocean level's whale breach (#793, `biomes/ocean/whaleBreach.ts`): where and when it breaches across the ride; with
     * `rescue`, also netted beside the glass tunnel, its floats a bonus to shoot (Free the Whale, #1380). In Boss Rush and on
     * the Night Ride too.
     */
    whale: WhaleBreachSpec
  }
}

export const mechanic: LevelMechanic<'whale'> = { Component: Whale }
