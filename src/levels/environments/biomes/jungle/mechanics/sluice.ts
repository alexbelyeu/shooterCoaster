import type { LevelMechanic } from '@/levels/levelMechanics'
import SluiceShrine from '../SluiceShrine'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * Shut the falls (#1416, `biomes/jungle/sluice.ts`): the sluice gate on the waterfall's lip and the shrine behind its
     * curtain. Its masks are a bonus outside `maxScore` (`scoreSources/shrineMasks.ts`, counted from the registry, so
     * `scoreLimits` has them). Day ride only, not in Boss Rush.
     */
    sluice: true
  }
}

export const mechanic: LevelMechanic<'sluice'> = { Component: SluiceShrine, dayOnly: true, notInBossRush: true }
