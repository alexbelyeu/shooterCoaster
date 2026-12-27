/** The words of the spotter's book (#2656, `SpottersBook.tsx`): what each find is called and, until then, where to look. Pure. */
import { HIDDEN_GOLD_ID, levelMedals } from '@/levels/medals'
import { spotsIn, type Spot } from '@/levels/spotted'
import type { LevelConfig } from '@/types/level'

type Named = Exclude<Spot, typeof HIDDEN_GOLD_ID>

/** What a place is called while it is empty, and how its thing shows itself. */
const KINDS: Record<Spot, readonly [name: string, when: string]> = {
  rareSight: ['Rare visitor', 'Comes on some rides, never your first.'],
  [HIDDEN_GOLD_ID]: ['Hidden Gold', 'Out by day.'],
  nightSight: ['Night sight', 'Only after dark.'],
  champion: ['Champion', 'Every ride, and one shot is never enough.'],
}

/** Per world: a find's name, and the hint that must not give it away. */
export const FINDS: Record<string, Partial<Record<Named, readonly [name: string, hint: string]>>> = {
  level1: {
    rareSight: ['Giant Rubber Duck', 'Look over the park, past halfway.'],
    nightSight: ["The Fair's Fireworks", 'Look up as you set off.'],
    champion: ['Balloon Giraffe', 'Look ahead, near halfway.'],
  },
  level2: {
    rareSight: ['Upside-Down Caravan', 'Look at the sky, early on.'],
    nightSight: ['Falling Star', 'Look up, and be quick.'],
    champion: ['Sun Scarab', 'Look ahead, once the storm is past.'],
  },
  level3: {
    rareSight: ['Message in a Bottle', 'Watch the water behind the big wave.'],
    nightSight: ['Glowing Ray', 'Watch the water under the rails.'],
    champion: ['Anglerfish', 'Look ahead, as the glass tunnel ends.'],
  },
  level4: {
    rareSight: ['Rocket Penguin', 'Watch the northern lights.'],
    nightSight: ['Loose Ribbon of Aurora', 'Look up. It comes down to you.'],
    champion: ['Walrus on Thin Ice', 'Look ahead, as the snowstorm starts.'],
  },
  level5: {
    rareSight: ['Phoenix', 'Watch the lava, past halfway.'],
    nightSight: ['Ring of Blue Fire', 'Watch the top of the volcano.'],
    champion: ['Golem King', 'Look ahead, near halfway.'],
  },
  level6: {
    rareSight: ['Paper Aeroplane', 'Look down the hall, early on.'],
    nightSight: ['Mirror Ball', 'Watch the ceiling.'],
    champion: ['Chalk Bag Rat', 'Look ahead, over the top of the wall.'],
  },
  level7: {
    rareSight: ['Neon Koi', 'Watch the avenue before the power goes.'],
    champion: ['Street Sweeper', 'Look ahead, once the power is out.'],
  },
  level8: {
    rareSight: ['Runaway Idol', 'Look ahead in the dark passage.'],
    nightSight: ['Firefly Moth', 'Watch the air over the rails.'],
    champion: ['Tongue-Tied Frog', 'Look ahead, once past the falls.'],
  },
  level9: {
    rareSight: ['Flying Postman', 'Look over the islands, early on.'],
    nightSight: ['Ghost Ship', 'Look out across the clouds.'],
    champion: ['Runaway Weathercock', 'Look ahead, over the islands.'],
  },
  level10: {
    rareSight: ['Canary of Light', 'Look ahead over the lake.'],
    champion: ['Mother of the Colony', 'Look ahead, before the lake.'],
  },
}

export interface BookEntry {
  spot: Spot
  found: boolean
  name: string
  line: string
  /** Its picture's id in `spottersBook.svg`. */
  art: string
}

/** A world's spread: each thing it hides, named and drawn once it is found, a shape and a hint before. */
export function bookSpread(level: Pick<LevelConfig, 'id' | 'nightDescription' | 'champion'>, saved: readonly string[] = []): BookEntry[] {
  return spotsIn(level).map((spot) => {
    const found = saved.includes(spot)
    const [kind, when] = KINDS[spot]
    const gold = spot === HIDDEN_GOLD_ID
    const [name, hint] = gold ? [kind, `${levelMedals(level.id).find((m) => m.id === spot)?.line}.`] : (FINDS[level.id]?.[spot] ?? [kind, ''])
    if (!found) return { spot, found, name: kind, line: `${when} ${hint}`, art: `lost-${spot}` }
    return { spot, found, name, line: gold ? 'Hit by a sharp eye' : kind, art: gold ? spot : `${level.id}-${spot}` }
  })
}
