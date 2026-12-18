import type { LevelMechanic } from '@/levels/levelMechanics'
import EchoPings from '../EchoPings'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /**
     * Level 10's Echo (#1410, `combat/echo.ts`): in a dark section each shot pings where it lands (`EchoPings`), and the
     * bats of its waves in the dark (`EnemyWave.echo`) pay an "Echo!" when one shows them. A level with a wave in the dark
     * lists it (LevelRegistry.test.ts). Not in Boss Rush.
     */
    echo: true
  }
}

export const mechanic: LevelMechanic<'echo'> = { Component: EchoPings, notInBossRush: true }
