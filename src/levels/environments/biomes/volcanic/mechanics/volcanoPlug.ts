import type { LevelMechanic } from '@/levels/levelMechanics'
import VolcanoPlug from '../VolcanoPlug'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * A volcanic level's plug (#1379, `biomes/volcanic/plug.ts`), whose blow-out releases the `UNCORKED.event` wave and
     * starts the eruption; needs a track down `INFERNO_TOWER`'s drop. A Boss Rush stage finds it blown.
     */
    volcanoPlug: true
  }
}

export const mechanic: LevelMechanic<'volcanoPlug'> = { Component: VolcanoPlug }
