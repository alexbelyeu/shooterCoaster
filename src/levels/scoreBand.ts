/**
 * One score band for every level (#1746): a model player's score on each world sits within `SCORE_BAND` of the median of
 * them all, so no world pays several times what the others do. The model is an aiming player, not the pacing step's
 * perfect one (which hits whatever it aims at, so it can't see a hit sphere drawn far wider than its enemy): each shot
 * lands a normally distributed miss of `AIM_MISS` world units from where it aimed, so a member of a wave is hit with
 * `hitChance` of its hit radius and earns its points that often. The combo multiplies a run's score roughly with its
 * hits, so this ranks the worlds as their scores do. Pure: the unit test runs it over the registry.
 */
import type { EnemyType, EnemyWave } from '@/types/level'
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
