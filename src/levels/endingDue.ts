import type { LevelConfig } from '@/types/level'
import type { RunMode } from '@/types/game'

/**
 * Whether a finished run ends the campaign: the last level's boss beaten, every other level at a star or more, and the ending not seen yet.
 * Apart from `ui/screens/ending.ts`: a module both the results' and the level select's chunks import lands in the startup JS.
 */
export function endingDue(
  levels: readonly Pick<LevelConfig, 'id'>[],
  saves: Readonly<Record<string, { stars: number }>>,
  run: { levelId: string | null; mode: RunMode['mode']; bossBeaten: boolean },
  seen: boolean,
): boolean {
  const last = levels[levels.length - 1]
  return (
    !seen &&
    run.mode === 'campaign' &&
    run.bossBeaten &&
    run.levelId === last.id &&
    levels.every((l) => l === last || (saves[l.id]?.stars ?? 0) >= 1)
  )
}
