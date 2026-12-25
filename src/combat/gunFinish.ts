/** The gun finishes the prize booth gives out for stars (#2560) and for a week's stamps (#2625), pure: paint alone, never a figure. */

/** A pattern painted over the gun's body: stripes, or dots, `per` model unit, `size` 0 to 0.5 of a cell; `glow` is its own light (linear). */
interface FinishMark {
  color: string
  dots: boolean
  per: number
  size: number
  glow: number
}

export interface GunFinish {
  id: 'house' | 'tin' | 'brass' | 'candy' | 'carousel' | 'midnight' | 'gold' | 'ink'
  name: string
  /** Stars in all, over every world, that win it: 0 for one stars can't buy. */
  stars: number
  /** Stamps in one week of the Daily Run's card that win it. */
  stamps?: number
  /** What wins it, in words, where that isn't stars. */
  price?: string
  body: string
  dark: string
  accent: string
  sight: string
  mark?: FinishMark
}

/** In winning order. Bodies are no darker than the house gun's, so none is harder to see in the dark (#2294). */
export const GUN_FINISHES: readonly GunFinish[] = [
  { id: 'house', name: 'House gun', stars: 0, body: '#566072', dark: '#1f232b', accent: '#ff8a1f', sight: '#ff3b3b' },
  { id: 'tin', name: 'Painted tin', stars: 3, body: '#2f9a68', dark: '#7d1c20', accent: '#f6e7c1', sight: '#ff3b3b' },
  { id: 'brass', name: 'Brass', stars: 8, body: '#a87a3c', dark: '#4a2416', accent: '#a3262b', sight: '#ff3b3b' },
  {
    id: 'candy', name: 'Candy stripe', stars: 14, body: '#fff1dc', dark: '#9c1622', accent: '#d9301f', sight: '#63b7e6',
    mark: { color: '#d9301f', dots: false, per: 9, size: 0.25, glow: 0 },
  },
  {
    id: 'carousel', name: 'Carousel horse', stars: 20, body: '#e8709f', dark: '#2b5f94', accent: '#ffd257', sight: '#ffffff',
    mark: { color: '#fff1dc', dots: true, per: 9, size: 0.3, glow: 0 },
  },
  {
    id: 'midnight', name: 'Midnight', stars: 25, body: '#3f5ab4', dark: '#262a5c', accent: '#e9b53d', sight: '#ff3b3b',
    mark: { color: '#ffdf9a', dots: true, per: 9, size: 0.2, glow: 1 },
  },
  { id: 'gold', name: 'Solid gold', stars: 30, body: '#ffc42e', dark: '#c07d10', accent: '#fff0a8', sight: '#d9301f' },
  {
    id: 'ink', name: 'Stamp ink', stars: 0, stamps: 5, price: 'five stamps in a week', body: '#8a5bd0', dark: '#4b2a86', accent: '#f6e7c1', sight: '#ffd257',
    mark: { color: '#f6e7c1', dots: false, per: 5, size: 0.12, glow: 0 },
  },
]

/** The finish saved as `id`; the house gun for one this build doesn't know. */
export function gunFinish(id: string): GunFinish {
  return GUN_FINISHES.find((f) => f.id === id) ?? GUN_FINISHES[0]
}

/** What the player has: stars in all, and the most stamps in any one week. */
export interface FinishCount {
  stars: number
  stamps: number
}

export function finishOpen({ stars, stamps = 0 }: GunFinish, has: FinishCount): boolean {
  return stars <= has.stars && stamps <= has.stamps
}

/** The finish won by going from `before` to `after`, the last of them if several. */
export function finishWon(before: FinishCount, after: FinishCount): GunFinish | undefined {
  return GUN_FINISHES.filter((f) => !finishOpen(f, before) && finishOpen(f, after)).pop()
}
