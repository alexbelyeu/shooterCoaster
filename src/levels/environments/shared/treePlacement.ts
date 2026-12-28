import { getTerrainSlope, type HeightFunction } from '@/utils/terrainNoise'
import { createRng, hashString } from '@/utils/rng'
import type { BiomeType } from '@/types/level'
import type { ArcTable } from '@/track/arcLength'
import type { TourObstacle } from '@/track/introTour'
import { buildTrackIndex } from './trackClearance'
import type { BiomeDefinition, BiomeTreeConfig } from './types'

/** XZ gap from the track to a trunk, past the widest canopy: a ride running low through the trees (level 4's) stays clear. */
const TREE_TRACK_CLEAR = 40

/** A mesh's place on its tree: h/H = base + span · local y, and its instance Y scale is span · H. */
export interface TreePart {
  base: number
  span: number
}

export const TRUNK_PART: TreePart = { base: 0.3, span: 0.6 }
export const CANOPY_PART: TreePart = { base: 0.75, span: 0.5 }
/** A crown's half-width, as a share of its tree's height. */
export const CROWN_WIDTH = 0.4

export interface PlacedTree {
  x: number
  y: number
  z: number
  height: number
  color: string
  typeIdx: number
}

/**
 * A level's trees (`TreeField` draws them; the volcanic Overflow sets them alight, #1386): standing on `groundFn`, scattered over `heightFn` with
 * slope rejection and biome variety, off the rails; `seed` fixes the layout. `count` is capped by the biome's `maxCount`.
 */
function placeTrees(count: number, config: BiomeTreeConfig, heightFn: HeightFunction, groundFn: HeightFunction, track: ArcTable, seed: number): PlacedTree[] {
  const treeTypes = config.types
  const actualCount = config.maxCount === undefined ? count : Math.min(config.maxCount, count)
  if (actualCount === 0 || treeTypes.length === 0) return []
  const rng = createRng(seed)
  const trackIndex = buildTrackIndex(track)
  const trees: PlacedTree[] = []
  let attempts = 0
  while (trees.length < actualCount && attempts < actualCount * 5) {
    attempts++
    const r = config.minRadius + rng() * (config.maxRadius - config.minRadius)
    const theta = rng() * Math.PI * 2
    const x = Math.cos(theta) * r
    const z = Math.sin(theta) * r
    if (trackIndex.near(x, z, TREE_TRACK_CLEAR)) continue
    if (getTerrainSlope(heightFn, x, z) > config.maxSlope) continue
    const typeIdx = Math.floor(rng() * treeTypes.length)
    const tType = treeTypes[typeIdx]
    const height = rng.range(tType.heightRange[0], tType.heightRange[1])
    trees.push({ x, y: groundFn(x, z), z, height, color: tType.canopyColors(rng), typeIdx })
  }
  return trees
}

/** The trees as the intro's tour keeps clear of them (#2810): each as wide as its crown, up to its top. */
function treeObstacles(trees: readonly PlacedTree[]): TourObstacle[] {
  return trees.map(({ x, y, z, height }) => ({ x, z, r: height * CROWN_WIDTH, top: y + height * (CANOPY_PART.base + CANOPY_PART.span) }))
}

/** `biome`'s trees on a level that asks for `count`, the same on every visit. */
export function levelTrees(biome: BiomeType, { trees }: Pick<BiomeDefinition, 'trees'>, count: number | undefined, heightFn: HeightFunction, groundFn: HeightFunction, track: ArcTable): PlacedTree[] {
  return trees ? placeTrees(count ?? 0, trees, heightFn, groundFn, track, hashString(`trees:${biome}`)) : []
}

/** Everything the intro's tour keeps clear of in a world: what it lists as `tall`, and the level's `trees`. */
export function tourObstacles({ tall }: Pick<BiomeDefinition, 'tall'>, groundFn: HeightFunction, track: ArcTable, trees: readonly PlacedTree[]): TourObstacle[] {
  return [...(tall?.(groundFn, track) ?? []), ...treeObstacles(trees)]
}
