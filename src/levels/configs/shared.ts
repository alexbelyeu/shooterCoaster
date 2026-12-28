/**
 * Wave and boss times come from the pacing template (`pacing.ts`): a level lists its roster, never seconds.
 * What the level files (`level1.ts` …) share; what one level alone uses stays in its file, and no level file imports another.
 */

import type { EnemyType, Formation } from '@/types/level'
import type { PacedLevel, PacedWave } from '../pacing'

/** Where a wave hangs, and how wide. */
export const over = (ahead: number, side: number, up: number, formationSpread: number) => ({ formationOrigin: { ahead, side, up }, formationSpread })

/** A small row in the air along the rider's look, so an upright phone's narrow view has it too (#2862): how far ahead, to the side of and above the eye. */
export const onLook = (type: EnemyType, formation: Formation, formationSpread: number, count: number, ahead: number, side: number, up: number, weight?: number): PacedWave => (
  { type, count, formation, formationSpread, formationOrigin: { ahead, side, up, onLook: true }, weight }
)

/**
 * Waves at their own level seconds, after the paced ones (so those keep their seeded slots): during the boss's fight (#1059:
 * level 2's crows over the Giant Scorpion's slalom), or timed to a set-piece (#1369: level 1's balloons in the Hall of Mirrors). Not a `Roster` field, to keep `paceLevel` out of the startup JS budget's way; their seconds
 * are checked in LevelRegistry.test.ts.
 */
export function withWavesAt(paced: PacedLevel, ...waves: [seconds: number[], wave: PacedWave][]): PacedLevel {
  for (const [seconds, wave] of waves) for (const spawnDelay of seconds) paced.enemies.push({ ...wave, spawnDelay })
  return paced
}
