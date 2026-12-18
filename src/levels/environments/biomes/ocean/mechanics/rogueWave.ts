import type { LevelMechanic } from '@/levels/levelMechanics'
import type { RogueWaveSpec } from '@/types/level'
import RogueWave from '../RogueWave'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * An ocean level's Rogue Wave (#1375, `biomes/ocean/rogueWave.ts`): one swell that rolls at the ride and passes under its
     * crest; a `surf` wave's sharks ride it (`LevelRegistry.test.ts`). In Boss Rush and on the Night Ride too.
     */
    rogueWave: RogueWaveSpec
  }
}

export const mechanic: LevelMechanic<'rogueWave'> = { Component: RogueWave }
