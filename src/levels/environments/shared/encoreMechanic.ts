import { createElement } from 'react'
import type { LevelMechanic } from '@/levels/levelMechanics'
import Encore, { type EncorePrizes } from './Encore'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /** Its boss beaten early bursts into its world's prizes (#2686); their points are in `maxScore`. Not in Boss Rush, whose stage ends on the kill. */
    encore: true
  }
}

/** The `encore` mechanic of a world whose bosses burst into `prizes` (`biomes/<biome>/mechanics/encore.ts`). */
export const encoreMechanic = (prizes: EncorePrizes): LevelMechanic<'encore'> => ({
  Component: () => createElement(Encore, { prizes }),
  notInBossRush: true,
})
