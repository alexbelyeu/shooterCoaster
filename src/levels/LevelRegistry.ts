import type { LevelConfig } from '@/types/level'
// In the order that gzips this chunk smallest: configs that read alike near each other (#3386, as `biomes/city/world.ts`). `LEVELS` has the play order.
import { level1 } from './configs/level1'
import { level5 } from './configs/level5'
import { level7 } from './configs/level7'
import { level8 } from './configs/level8'
import { level6 } from './configs/level6'
import { level9 } from './configs/level9'
import { level2 } from './configs/level2'
import { level4 } from './configs/level4'
import { level3 } from './configs/level3'
import { level10 } from './configs/level10'

/** Each level's config is its own file (#2654), so two builders on two levels never meet in one; what several share is `configs/shared.ts`. */
const LEVELS: LevelConfig[] = [level1, level2, level3, level4, level5, level6, level7, level8, level9, level10]

export function getLevelConfig(id: string): LevelConfig | undefined {
  return LEVELS.find((l) => l.id === id)
}

export function getAllLevels(): LevelConfig[] {
  return [...LEVELS].sort((a, b) => a.order - b.order)
}

/** The level whose `nextLevel` is `id` (its star unlocks `id`); null for the first level or an unknown id. */
export function previousLevel(
  id: string,
  levels: readonly Pick<LevelConfig, 'id' | 'nextLevel'>[] = LEVELS,
): string | null {
  return levels.find((l) => l.nextLevel === id)?.id ?? null
}
