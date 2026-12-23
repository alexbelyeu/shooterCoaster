import { RIVER_CONFIGS, RIVER_SEGMENTS, riverRow, TERRAIN_CELL, type LavaRiverConfig } from './lavaRiverPaths'

/** 1.5 terrain cells (~140 units), wider than the lava's own glow would be: the glow is baked per terrain vertex, so a narrower band would miss most of them. */
export const GLOW_RADIUS = 1.5 * TERRAIN_CELL

/** 0..1 glow at (x, z): 1 at a river's edge and under it, 0 from GLOW_RADIUS beyond the edge, by the nearest of every third of its rows (~30 units apart). */
export function createLavaGlowSampler(
  rivers: readonly LavaRiverConfig[] = RIVER_CONFIGS,
  radius = GLOW_RADIUS,
): (x: number, z: number) => number {
  const lines = rivers.map((cfg) => ({ cfg, rows: Array.from({ length: RIVER_SEGMENTS / 3 + 1 }, (_, i) => riverRow(cfg, 3 * i)) }))
  return (x, z) => {
    let glow = 0
    for (const { cfg, rows } of lines) {
      let nearest = Infinity
      for (const { cx, cz } of rows) nearest = Math.min(nearest, (x - cx) ** 2 + (z - cz) ** 2)
      glow = Math.max(glow, 1 - Math.max(0, Math.sqrt(nearest) - cfg.halfWidth) / radius)
    }
    return glow * glow
  }
}
