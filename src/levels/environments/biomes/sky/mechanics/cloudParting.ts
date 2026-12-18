import type { LevelMechanic } from '@/levels/levelMechanics'
import PartingClouds from '../PartingClouds'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * A sky level's clouds part (#1400, `biomes/sky/cloudParting.ts`), the cloud sea tearing open under its jump gap's
     * landing and full by its next beat (`shared/partingTimes.ts`; the ride needs both, `LevelRegistry.test.ts`).
     */
    cloudParting: true
  }
}

export const mechanic: LevelMechanic<'cloudParting'> = { Component: PartingClouds }
