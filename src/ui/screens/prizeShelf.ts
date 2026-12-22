/** The level select's prize shelf (#2225), pure: a hook per star and Hidden Gold on offer, won prizes first in world order. */
import { HIDDEN_GOLD_ID } from '@/levels/medals'
import { STARS_PER_LEVEL, type LevelCard } from './levelSelectModel'

/** A world's first, second and third star prizes; its Hidden Gold wins the duck. */
export type PrizeKind = 'pennant' | 'goldfish' | 'plush' | 'duck'

const STAR_PRIZES: readonly PrizeKind[] = ['pennant', 'goldfish', 'plush']

/** The prize a world's `star`th star (1 to 3) wins: the shelf hangs it and the results board shows it won (#2250). */
export function starPrize(star: number): PrizeKind {
  return STAR_PRIZES[star - 1]
}

export interface PrizeHook {
  prize: PrizeKind | null
  levelId: string | null
  /** An empty hook in a row the narrow shelf leaves off: past the last row with a prize, never the first. */
  spare: boolean
}

export interface PrizeShelf {
  hooks: PrizeHook[]
  won: number
  stars: number
  gold: number
}

/** Hooks to a row on the narrow shelf (below the 960 px wall layout). */
export const SHELF_ROW = 10

type ShelfCard = Pick<LevelCard, 'id' | 'stars' | 'medals'>

export function buildPrizeShelf(cards: readonly ShelfCard[]): PrizeShelf {
  const won: PrizeHook[] = []
  let stars = 0
  let gold = 0
  for (const card of cards) {
    const earned = Math.max(0, Math.min(STARS_PER_LEVEL, card.stars))
    for (let s = 1; s <= earned; s++) {
      won.push({ prize: starPrize(s), levelId: card.id, spare: false })
    }
    stars += earned
    if (card.medals.some((m) => m.id === HIDDEN_GOLD_ID && m.earned)) {
      won.push({ prize: 'duck', levelId: card.id, spare: false })
      gold++
    }
  }
  const total = cards.length * (STARS_PER_LEVEL + 1)
  const narrowShown = Math.max(SHELF_ROW, Math.ceil(won.length / SHELF_ROW) * SHELF_ROW)
  const hooks = [...won]
  for (let i = won.length; i < total; i++) hooks.push({ prize: null, levelId: null, spare: i >= narrowShown })
  return { hooks, won: won.length, stars, gold }
}

/** The invitation while the shelf is bare, the count once something hangs on it. */
export function shelfLine(shelf: Pick<PrizeShelf, 'won' | 'hooks'>): string {
  if (shelf.won === 0) return 'Win a star, take a prize home'
  if (shelf.won === shelf.hooks.length) return 'You cleaned out the booth'
  return `${shelf.won} of ${shelf.hooks.length} prizes won`
}
