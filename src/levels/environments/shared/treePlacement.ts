import { getTerrainSlope, type HeightFunction } from '@/utils/terrainNoise'
import { createRng } from '@/utils/rng'
import type { ArcTable } from '@/track/arcLength'
import { buildTrackIndex } from './trackClearance'
import type { BiomeTreeConfig } from './types'

/** XZ gap from the track to a trunk, past the widest canopy: a ride running low through the trees (level 4's) stays clear. */
const TREE_TRACK_CLEAR = 40

export interface PlacedTree {
  x: number
  y: number
  z: number
  height: number
  color: string
  typeIdx: number
}

/**
 * A level's trees (`TreeField` draws them; the volcanic Overflow sets them alight, #1386): scattered on the terrain with
 * slope rejection and biome variety, off the rails; `seed` fixes the layout. `count` is capped by the biome's `maxCount`.
 */
export function placeTrees(count: number, config: BiomeTreeConfig, heightFn: HeightFunction, track: ArcTable, seed: number): PlacedTree[] {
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
    trees.push({ x, y: heightFn(x, z), z, height, color: tType.canopyColors(rng), typeIdx })
  }
  return trees
}
