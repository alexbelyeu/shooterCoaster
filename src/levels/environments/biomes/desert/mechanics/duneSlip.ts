import type { LevelMechanic } from '@/levels/levelMechanics'
import DuneSlip from '../DuneSlip'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * A desert level's dune slip (#1364, `biomes/desert/duneSlip.ts`): the dune its `slip` wave crosses the foot of (the
     * level has one such wave, `LevelRegistry.test.ts`), whose cornice, shot, buries the pack. The spawner places the wave
     * from the same dune (`BiomeDefinition.slip`). Not in Boss Rush, which spawns no waves.
     */
    duneSlip: true
  }
}

export const mechanic: LevelMechanic<'duneSlip'> = { Component: DuneSlip, notInBossRush: true }
