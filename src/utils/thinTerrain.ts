/** Fewer ground triangles where nobody can tell (#2904): square blocks of the terrain grid are drawn as one cell where it is level or far from the rails. */
import type { BiomeType } from '@/types/level'
import { BIOME_TERRAIN_CONFIGS, gridHeights, gridSurface, sightClear, TERRAIN_MESH_SEGMENTS, type HeightFunction, type TrackSample } from './terrainNoise'

/** A block's side over its distance from the rails, at most: far facets look no bigger than a plain cell does nearby. */
const FACET_ANGLE = 0.16
/** How far a vertex may move over its distance from the rails: about six pixels on a 1080p screen, out among the hazed hills. */
const SEEN_ANGLE = 0.009
/** The same for a block other hills hide from the whole ride. */
const HIDDEN_ANGLE = 0.04
/** Track samples from one place the hills are measured and looked at from to the next, and the eye's height over the rails there. */
const SEAT_STEP = 16
const EYE_HEIGHT = 12
/** Cells a side of the largest block; `TERRAIN_MESH_SEGMENTS` is a multiple of it. */
const LARGEST_BLOCK = 8

export interface DrawnTerrain {
  /** Height of the ground as drawn, thinned blocks included. */
  surface: HeightFunction
  /** A thinned ground's triangles, as vertices of the full grid (row-major in z); absent, every cell is drawn. */
  index?: Uint16Array
}

/** Triangles between two edges that meet at `corner`, from their far ends to it. */
function zip(index: number[], left: readonly number[], right: readonly number[], corner: number): void {
  let [l] = left
  let [r] = right
  for (let k = 1; k < Math.max(left.length, right.length); k++) {
    if (k < left.length) index.push(l, left[k], r)
    l = left[k] ?? l
    if (k < right.length) index.push(l, right[k], r)
    r = right[k] ?? r
  }
  index.push(l, corner, r)
}

/** Thins the `size`-wide grid of `heights`, settling the vertices it drops, and returns the triangles. */
function thinTerrain(heights: Float64Array, size: number, track: readonly TrackSample[]): Uint16Array {
  const segments = TERRAIN_MESH_SEGMENTS
  const n = segments + 1
  const cell = size / segments
  const half = size / 2
  const seats = track.filter((_, i) => i % SEAT_STEP === 0)
  const vertex: HeightFunction = (x, z) => heights[Math.round((z + half) / cell) * n + Math.round((x + half) / cell)]

  /** Units from the rails, seen from above, to anywhere in the block. */
  const railsFrom = (ix: number, iz: number, s: number) => {
    const x = (ix + s / 2) * cell - half
    const z = (iz + s / 2) * cell - half
    let nearest = Infinity
    for (const p of seats) nearest = Math.min(nearest, (p.x - x) ** 2 + (p.z - z) ** 2)
    return Math.sqrt(nearest) - s * cell * Math.SQRT1_2
  }
  /** Level out to the cells round the block: they tilt its rim's normals, which its colours come from. */
  const isLevel = (ix: number, iz: number, s: number) => {
    const y = heights[iz * n + ix]
    for (let z = Math.max(0, iz - 1); z <= Math.min(segments, iz + s + 1); z++)
      for (let x = Math.max(0, ix - 1); x <= Math.min(segments, ix + s + 1); x++) if (heights[z * n + x] !== y) return false
    return true
  }
  /** The block's own height at (u, v) of its `s` cells: two triangles, split along the diagonal a plain cell is. */
  const flattened = (ix: number, iz: number, s: number, u: number, v: number) => {
    const b = heights[iz * n + ix + s]
    const c = heights[(iz + s) * n + ix]
    if (u + v <= s) {
      const a = heights[iz * n + ix]
      return a + ((b - a) * u + (c - a) * v) / s
    }
    const d = heights[(iz + s) * n + ix + s]
    return d + ((c - d) * (s - u) + (b - d) * (s - v)) / s
  }
  /** Whether the block's middle, at the height `top`, shows from the eye over `p`. */
  const isSeen = (p: TrackSample, ix: number, iz: number, s: number, top: number) => {
    const y = p.y + EYE_HEIGHT
    const dx = (ix + s / 2) * cell - half - p.x
    const dz = (iz + s / 2) * cell - half - p.z
    const away = Math.hypot(dx, dz)
    const t = 1 - (s * cell) / away
    // Back from the block: the hill that hides it is mostly the one in front of it.
    return sightClear(vertex, p.x + dx * t, y + (top - y) * t, p.z + dz * t, p.x, y, p.z, Math.ceil(away / cell))
  }
  const fits = (ix: number, iz: number, s: number) => {
    if (isLevel(ix, iz, s)) return true
    const far = railsFrom(ix, iz, s)
    if (s * cell > far * FACET_ANGLE) return false
    let off = 0
    let top = -Infinity
    for (let v = 0; v <= s; v++) {
      for (let u = 0; u <= s; u++) {
        const y = heights[(iz + v) * n + ix + u]
        off = Math.max(off, Math.abs(y - flattened(ix, iz, s, u, v)))
        top = Math.max(top, y)
      }
    }
    return off <= far * SEEN_ANGLE || (off <= far * HIDDEN_ANGLE && !seats.some((p) => isSeen(p, ix, iz, s, top)))
  }

  // Largest first, each block's vertices settling onto it: a finer neighbour's edge then meets it exactly.
  const covered = new Uint8Array(n * n)
  const isCorner = new Uint8Array(n * n)
  const blocks: [a: number, s: number][] = []
  for (let s = LARGEST_BLOCK; s >= 1; s /= 2) {
    for (let iz = 0; iz < segments; iz += s) {
      for (let ix = 0; ix < segments; ix += s) {
        const a = iz * n + ix
        if (covered[a] || (s > 1 && !fits(ix, iz, s))) continue
        blocks.push([a, s])
        for (let v = 0; v <= s; v++) {
          for (let u = 0; u <= s; u++) {
            const k = a + v * n + u
            heights[k] = flattened(ix, iz, s, u, v)
            if (u < s && v < s) covered[k] = 1
            if (u % s === 0 && v % s === 0) isCorner[k] = 1
          }
        }
      }
    }
  }

  const index: number[] = []
  for (const [a, s] of blocks) {
    const b = a + s
    const c = a + s * n
    // An edge from one end of the diagonal, through every corner a finer neighbour has on it: no T-junctions, so no pinholes.
    const edge = (from: number, step: number) => Array.from({ length: s }, (_, k) => from + k * step).filter((v) => isCorner[v])
    zip(index, edge(b, -1), edge(c, -n), a)
    zip(index, edge(c, 1), edge(b, n), c + s)
  }

  return new Uint16Array(index)
}

/** `biome`'s ground as drawn: what the mesh is built from, and what everything stands on. */
export function drawnTerrain(biome: BiomeType, heightFn: HeightFunction, track: readonly TrackSample[]): DrawnTerrain {
  const config = BIOME_TERRAIN_CONFIGS[biome]
  const heights = gridHeights(heightFn, config.meshSize)
  const index = 'thin' in config && config.thin ? thinTerrain(heights, config.meshSize, track) : undefined
  return { surface: gridSurface(heights, config.meshSize), index }
}
