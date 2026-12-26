/**
 * The spotter's book (#2656): the things a world hides, and which of them a player has found by shooting them. A find is
 * saved in `savedMedals` beside the world's medals, under its `Spot` id: the Hidden Gold is a medal already. Pure: no
 * React, three.js or store imports. What each find is called and where to look is the page's own (`ui/screens/spottersBook.ts`).
 */
import type { LevelConfig } from '@/types/level'
import { HIDDEN_GOLD_ID } from './medals'

/** The things that can be found, each with what the results call it. */
const SPOTS = {
  rareSight: 'rare visitor',
  [HIDDEN_GOLD_ID]: 'Hidden Gold',
  nightSight: 'night sight',
  champion: 'champion',
}

export type Spot = keyof typeof SPOTS

type Hides = Pick<LevelConfig, 'nightDescription' | 'champion'>

/** What a world hides, in the book's order. Every world has a rare visitor and a Hidden Gold. */
export function spotsIn(level: Hides): Spot[] {
  const spots: Spot[] = ['rareSight', HIDDEN_GOLD_ID]
  if (level.nightDescription) spots.push('nightSight')
  if (level.champion) spots.push('champion')
  return spots
}

/** How much of the book is filled. */
export function bookCount(levels: readonly (Hides & { id: string })[], saved: Record<string, readonly string[] | undefined>): { found: number; total: number } {
  const all = levels.flatMap((l) => spotsIn(l).map((spot) => !!saved[l.id]?.includes(spot)))
  return { found: all.filter(Boolean).length, total: all.length }
}

/** The results' line on what a run found for the first time, or null: `feats` holds only new sights and champions (`combat/spot.ts`), `medals` all the run won. */
export function foundLine(feats: readonly string[], medals: readonly string[], saved: readonly string[] = []): string | null {
  const names = [...feats, ...medals.filter((id) => !saved.includes(id))].flatMap((id) => (id in SPOTS ? `the ${SPOTS[id as Spot]}` : []))
  if (names.length === 0) return null
  return `Your first hit on ${names.join(' and ')}! ${names.length > 1 ? "They're" : "It's"} in your spotter's book.`
}
