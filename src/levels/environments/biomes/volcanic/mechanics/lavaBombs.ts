import type { LevelMechanic } from '@/levels/levelMechanics'
import LavaBombs from '../LavaBombs'
import type { LavaBombSpec } from '../lavaBomb'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * A volcanic level's lava bombs (#1377, `biomes/volcanic/LavaBombs.tsx`): when the crater throws them, and which the
     * drakes catch (`LavaBombSpec`). Shot in the air one airbursts (`scoring.ts` `AIRBURST`). Not in Boss Rush.
     */
    lavaBombs: LavaBombSpec
  }
}

export const mechanic: LevelMechanic<'lavaBombs'> = { Component: LavaBombs, notInBossRush: true }
