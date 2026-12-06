import type { ArcTable } from '@/track/arcLength'
import type { HeightFunction } from '@/utils/terrainNoise'

/**
 * Level 5's Overflow (#1386, brief `docs/levels/level5.md` (c)): once the plug has blown (#1379, 16-21 s) the volcano
 * overflows, and the lava's level climbs over the plain from the river beds, round the camelbacks and up to the rails,
 * where the car skims just over it. Pure and allocation-free per call: every function takes `t`, the level second now.
 *
 * On level time, not on `volcano:uncorked`'s: the plug blows by the drop's floor (~20.5 s) whoever blows it, before the
 * rise starts (`overflow.test.ts` pins it), so the enemies' footing (`overflowFloor`, the biome's `standOn`), the review
 * and a run started part way all agree on the lava's height.
 */
export const OVERFLOW = {
  /** The rise's level seconds: dry ground at `from`, the lake full at `to`, when the Magma Titan rises out of it. */
  from: 22,
  to: 40,
  /** The level before the rise: under the plain's flat floor (0), so nothing shows. */
  low: -4,
  /**
   * The full lake's level: a car's height under the plain's rails (y 38-40), over the trench the terrain keeps under them (25), so the
   * whole low run skims it.
   */
  high: 29,
  /** How far an enemy's feet stand into it: wading, not standing on the crust or under it. */
  wade: 3,
  /** A tree catches once the lava stands this deep round its foot, then up to `spreadS` later (the fire spreading, not one flash). */
  catchDepth: 2,
  spreadS: 3,
  /** The car's wheels throw sparks at a valley whose rails are this close over the lava. */
  sparkReach: 20,
} as const

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1)

/** The lava's level at level second `t`: easing out (fast from the river beds, slowing as it spreads over the plain). */
export function overflowLevel(t: number): number {
  const u = 1 - clamp01((t - OVERFLOW.from) / (OVERFLOW.to - OVERFLOW.from))
  return OVERFLOW.low + (OVERFLOW.high - OVERFLOW.low) * (1 - u * u * u)
}

/** The level second the lava reaches height `y` (`overflowLevel`'s inverse); Infinity for a height it never reaches. */
export function overflowReaches(y: number): number {
  const e = (y - OVERFLOW.low) / (OVERFLOW.high - OVERFLOW.low)
  if (e > 1) return Infinity
  return OVERFLOW.from + (1 - Math.cbrt(1 - clamp01(e))) * (OVERFLOW.to - OVERFLOW.from)
}

/** What an enemy stands on at (x, z), `ground` the terrain's there: the ground, or wading in the lava risen over it. */
export function overflowFloor(ground: number, t: number): number {
  return Math.max(ground, overflowLevel(t) - OVERFLOW.wade)
}

/** The level second a tree standing at `y` catches (Infinity: never), `spread` (0..1) its share of `OVERFLOW.spreadS`. */
export function treeCatches(y: number, spread: number): number {
  return overflowReaches(y + OVERFLOW.catchDepth) + spread * OVERFLOW.spreadS
}

/** The camelbacks' valleys: a track low point whose rails climb `rise` within `reach` units of arc on a side. */
const VALLEY = { rise: 15, reach: 250 } as const

export interface SkimValley {
  /** Track share. */
  t: number
  x: number
  y: number
  z: number
}

/**
 * The valleys the car skims the full lake in (`OVERFLOW.sparkReach`, over ground the lava covers): where its wheels throw
 * sparks. `ground` is the terrain as drawn.
 */
export function skimValleys(table: Pick<ArcTable, 't' | 'x' | 'y' | 'z' | 'count' | 'length'>, ground: HeightFunction): SkimValley[] {
  const step = table.length / (table.count - 1)
  const span = Math.max(1, Math.round(VALLEY.reach / step))
  const out: SkimValley[] = []
  for (let i = span; i < table.count - span; i++) {
    const y = table.y[i]
    if (y - OVERFLOW.high > OVERFLOW.sparkReach || ground(table.x[i], table.z[i]) >= OVERFLOW.high) continue
    let lowest = true
    let before = y
    let after = y
    for (let k = 1; k <= span && lowest; k++) {
      if (table.y[i - k] < y || table.y[i + k] <= y) lowest = false
      before = Math.max(before, table.y[i - k])
      after = Math.max(after, table.y[i + k])
    }
    if (lowest && Math.max(before, after) - y >= VALLEY.rise) out.push({ t: table.t[i], x: table.x[i], y, z: table.z[i] })
  }
  return out
}
