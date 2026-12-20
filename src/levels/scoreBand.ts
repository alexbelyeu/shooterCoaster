/**
 * One score band for every level (#1746): a model player's score on each world sits within `SCORE_BAND` of the median of
 * them all, so no world pays several times what the others do. The model is an aiming player, not the pacing step's
 * perfect one (which hits whatever it aims at, so it can't see a hit sphere drawn far wider than its enemy): each shot
 * lands a normally distributed miss of `AIM_MISS` world units from where it aimed, so a member of a wave is hit with
 * `hitChance` of its hit radius and earns its points that often.
 *
 * The combo pays most of a run's score (#2073: 55-75% in the ride review), and its multiplier climbs with the links in the
 * chain, so a world whose enemies take several shots each paid half the others' combo until each of those shots was a
 * link: `chainLinks` holds every level's links near the median's, and `finalBandProblems` checks the ride review's final
 * scores and their shares of `maxScore` (`FINAL_BAND`). Pure: the unit test runs it over the registry.
 */
import type { EnemyType, EnemyWave, LevelConfig } from '@/types/level'
import { FULL_CHARGE } from './jellyCharge'
import { SCORE_VALUES } from './scoring'

/** The model player's miss, world units (one axis): it hits a typical enemy (hit radius 55) with about three shots in five. */
export const AIM_MISS = 40

/** A level's model score as a share of the median level's (the issue's band, its floor lowered for level 3, `scoreBand.test.ts`). */
export const SCORE_BAND = { min: 0.5, max: 1.6 } as const

/** The chance a shot hits a target of hit radius `radius`: a two-axis normal miss inside the radius (Rayleigh). */
export function hitChance(radius: number, miss = AIM_MISS): number {
  return 1 - Math.exp(-(radius * radius) / (2 * miss * miss))
}

/** What the model player scores from a level's waves before the combo: every member's points, at its hit chance. */
export function modelScore(
  waves: readonly Pick<EnemyWave, 'type' | 'count'>[],
  radii: Readonly<Record<EnemyType, number>>,
  points: Readonly<Record<EnemyType, number>> = SCORE_VALUES,
): number {
  return waves.reduce((n, w) => n + w.count * points[w.type] * hitChance(radii[w.type]), 0)
}

/** Each score's share of the median of them all. */
export function bandShares(scores: Readonly<Record<string, number>>): Record<string, number> {
  const sorted = Object.values(scores).sort((a, b) => a - b)
  const mid = sorted.length / 2
  const median = sorted.length % 2 ? sorted[Math.floor(mid)] : (sorted[mid - 1] + sorted[mid]) / 2
  return Object.fromEntries(Object.entries(scores).map(([id, s]) => [id, s / median]))
}

/** A whole run's band (#2073): its final score, and that score's share of `maxScore`, each within this of the median level's. */
export const FINAL_BAND = { min: 0.7, max: 1.4 } as const

/**
 * The links a level's roster puts in the combo's chain: one a kill, and one for each charging hit on a jelly on a level that
 * charges them (`useGameStore` `registerChainHit`). The model player lands the same hits a second everywhere, so these set
 * how fast its chain climbs the tiers.
 */
export function chainLinks(level: Pick<LevelConfig, 'enemies' | 'jellyCharge'>, linksPerJelly: number = FULL_CHARGE): number {
  return level.enemies.reduce((n, w) => n + w.count * (level.jellyCharge && w.type === 'jellyfish' ? linksPerJelly : 1), 0)
}

/** A level's ride review: its final score and `maxScore`. */
export interface ReviewedRun {
  score: number
  maxScore: number
}

/** Each level whose final score or `score / maxScore` is outside `FINAL_BAND` of the median level's, as a line. */
export function finalBandProblems(runs: Readonly<Record<string, ReviewedRun>>): string[] {
  const score = bandShares(Object.fromEntries(Object.entries(runs).map(([id, r]) => [id, r.score])))
  const share = bandShares(Object.fromEntries(Object.entries(runs).map(([id, r]) => [id, r.score / r.maxScore])))
  const out = (x: number) => x < FINAL_BAND.min || x > FINAL_BAND.max
  return Object.keys(runs).flatMap((id) => [
    ...(out(score[id]) ? [`${id}: score ${score[id].toFixed(2)}x the median level's`] : []),
    ...(out(share[id]) ? [`${id}: score / maxScore ${share[id].toFixed(2)}x the median level's`] : []),
  ])
}
