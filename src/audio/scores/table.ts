import { nightScores } from './night'

/**
 * The score texts by id (`SCORES`): `index.ts` fills in the title and the results cuts, `loadWorld` each world's levels. Apart from
 * `index.ts`, so the level core imports none of its texts.
 */
export const SCORES: Record<string, string> = {}

/** Puts a world's level scores (`World.scores`, #1682) and the night takes made from them in `SCORES`. */
export function addWorldScores(scores: Readonly<Record<string, string>>): void {
  Object.assign(SCORES, scores, nightScores(scores))
}
