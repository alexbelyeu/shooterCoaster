import type { LevelMechanic } from '@/levels/levelMechanics'
import SluiceShrine from '../SluiceShrine'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * Shut the falls (#1416, `biomes/jungle/sluice.ts`): the sluice gate on the waterfall's lip and the shrine behind its
     * curtain. `maxScore` counts its masks' points; `scoreSources/shrineMasks.ts` gives the server their kills. Day ride only, not in Boss Rush.
     */
    sluice: true
  }
}

export const mechanic: LevelMechanic<'sluice'> = { Component: SluiceShrine, dayOnly: true, notInBossRush: true }
