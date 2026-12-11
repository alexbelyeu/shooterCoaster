/**
 * Simplex noise-based terrain height generation with per-biome configs.
 * Self-contained 2D simplex noise — no external dependencies.
 */

import type { BiomeType } from '@/types/level'

// --- 2D Simplex Noise (based on Stefan Gustavson's implementation) ---

const F2 = 0.5 * (Math.sqrt(3) - 1)
const G2 = (3 - Math.sqrt(3)) / 6

const grad3: [number, number][] = [
  [1, 1], [-1, 1], [1, -1], [-1, -1],
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [-1, 1], [1, -1], [-1, -1],
]

// Deterministic permutation table (seeded)
const perm = new Uint8Array(512)
const permMod12 = new Uint8Array(512)

function seedNoise(seed: number) {
  const p = new Uint8Array(256)
  for (let i = 0; i < 256; i++) p[i] = i
  // Fisher-Yates shuffle with seed
  let s = seed
  for (let i = 255; i > 0; i--) {
    s = (s * 16807 + 0) % 2147483647
    const j = s % (i + 1)
    const tmp = p[i]
    p[i] = p[j]
    p[j] = tmp
  }
  for (let i = 0; i < 512; i++) {
    perm[i] = p[i & 255]
    permMod12[i] = perm[i] % 12
  }
}

seedNoise(42)

function simplex2(x: number, y: number): number {
  const s = (x + y) * F2
  const i = Math.floor(x + s)
  const j = Math.floor(y + s)
  const t = (i + j) * G2
  const X0 = i - t
  const Y0 = j - t
  const x0 = x - X0
  const y0 = y - Y0

  const i1 = x0 > y0 ? 1 : 0
  const j1 = x0 > y0 ? 0 : 1

  const x1 = x0 - i1 + G2
  const y1 = y0 - j1 + G2
  const x2 = x0 - 1 + 2 * G2
  const y2 = y0 - 1 + 2 * G2

  const ii = i & 255
  const jj = j & 255

  let n0 = 0, n1 = 0, n2 = 0

  let t0 = 0.5 - x0 * x0 - y0 * y0
  if (t0 >= 0) {
    t0 *= t0
    const gi0 = permMod12[ii + perm[jj]]
    n0 = t0 * t0 * (grad3[gi0][0] * x0 + grad3[gi0][1] * y0)
  }

  let t1 = 0.5 - x1 * x1 - y1 * y1
  if (t1 >= 0) {
    t1 *= t1
    const gi1 = permMod12[ii + i1 + perm[jj + j1]]
    n1 = t1 * t1 * (grad3[gi1][0] * x1 + grad3[gi1][1] * y1)
  }

  let t2 = 0.5 - x2 * x2 - y2 * y2
  if (t2 >= 0) {
    t2 *= t2
    const gi2 = permMod12[ii + 1 + perm[jj + 1]]
    n2 = t2 * t2 * (grad3[gi2][0] * x2 + grad3[gi2][1] * y2)
  }

  // Returns value in [-1, 1]
  return 70 * (n0 + n1 + n2)
}

// --- Terrain Config ---

/** An outdoor biome's noise terrain. */
export interface NoiseTerrainConfig {
  /** Noise frequency (lower = larger features) */
  frequency: number
  /** Maximum amplitude in world units */
  amplitude: number
  /** Number of octaves for fractal detail */
  octaves: number
  /** How much each octave's amplitude decreases (0-1) */
  persistence: number
  /** Lacunarity: how much each octave's frequency increases */
  lacunarity: number
  /** Exponent applied to final height (>1 = sharper peaks, <1 = flatter) */
  exponent: number
  /** Use ridge noise (1 - abs(noise)) for sharp peaks */
  ridgeMode: boolean
  /** Y offset applied to the entire terrain (e.g. -40 for underwater) */
  baseY: number
  /** Radius of flat center valley (track area) */
  flatRadius: number
  /** Transition width from flat to full-height terrain */
  transitionWidth: number
  /** Side length of the rendered terrain mesh (`getTerrainMeshSize`). */
  meshSize: number
  /** Level ground cut into the hills for a landmark to stand on (the jungle's temple, #870). */
  terraces?: readonly Terrace[]
  /** Gorges cut down through the hills (the jungle's ravine under level 8's jump gap, #1181). */
  ravines?: readonly Ravine[]
}

/** Flat ground at height `y` within `radius` of (x, z), easing back into the noise over the next `falloff`. */
export interface Terrace {
  x: number
  z: number
  y: number
  radius: number
  falloff: number
}

/** `height` levelled towards each terrace it stands on or near. */
export function onTerraces(terraces: readonly Terrace[], x: number, z: number, height: number): number {
  for (const t of terraces) {
    const d = Math.hypot(x - t.x, z - t.z)
    if (d >= t.radius + t.falloff) continue
    const k = d <= t.radius ? 1 : 1 - smoothstep01((d - t.radius) / t.falloff)
    height += (t.y - height) * k
  }
  return height
}

/** A gorge along the segment (ax, az)–(bx, bz): a floor `halfWidth` either side of it at height `y`, its walls rising back into the noise over the next `wall`. */
export interface Ravine {
  ax: number
  az: number
  bx: number
  bz: number
  y: number
  halfWidth: number
  wall: number
}

/** Where (x, z) falls along the segment (ax, az)–(bx, bz): 0 at its start, 1 at its end, clamped. Allocates nothing. */
export function alongSegment(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax
  const dz = bz - az
  return Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
}

/** Units from (x, z) to the segment (ax, az)–(bx, bz). Allocates nothing. */
export function segmentDistance(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const u = alongSegment(x, z, ax, az, bx, bz)
  return Math.hypot(x - ax - u * (bx - ax), z - az - u * (bz - az))
}

/** `height` cut down into each ravine it stands in or on the walls of: never raised. */
export function inRavines(ravines: readonly Ravine[], x: number, z: number, height: number): number {
  for (const r of ravines) {
    const d = segmentDistance(x, z, r.ax, r.az, r.bx, r.bz)
    if (d >= r.halfWidth + r.wall) continue
    const k = d <= r.halfWidth ? 1 : 1 - smoothstep01((d - r.halfWidth) / r.wall)
    height = Math.min(height, height + (r.y - height) * k)
  }
  return height
}

function smoothstep01(t: number): number {
  return t * t * (3 - 2 * t)
}

/** An interior: its ground is the biome's own `BiomeDefinition.floor` (`groundOf`, `worlds.ts`), never noise; only the floor mesh's size. Exactly the biomes with a `floor` (terrainNoise.test.ts). */
export interface AuthoredFloorConfig {
  /** Side length of the rendered floor mesh (`getTerrainMeshSize`). */
  meshSize: number
  authoredFloor: true
}

export type TerrainConfig = NoiseTerrainConfig | AuthoredFloorConfig

export const BIOME_TERRAIN_CONFIGS: Record<BiomeType, TerrainConfig> = {
  themePark: {
    frequency: 0.0008,
    amplitude: 500,
    octaves: 5,
    persistence: 0.45,
    lacunarity: 2.2,
    exponent: 1.4,
    ridgeMode: false,
    baseY: 0,
    flatRadius: 600,
    transitionWidth: 800,
    meshSize: 6000,
  },
  desert: {
    frequency: 0.001,
    amplitude: 200,
    octaves: 3,
    persistence: 0.4,
    lacunarity: 2.0,
    exponent: 1.2,
    ridgeMode: true,
    baseY: 0,
    flatRadius: 600,
    transitionWidth: 600,
    meshSize: 6000,
  },
  ocean: {
    frequency: 0.0007,
    // High exponent: only the noise peaks rise above the water (y = 0), so beyond
    // the lagoon about half the sea is open water, an archipelago for the sea stacks.
    amplitude: 400,
    octaves: 4,
    persistence: 0.5,
    lacunarity: 2.3,
    exponent: 3,
    ridgeMode: false,
    baseY: -40,
    flatRadius: 600,
    transitionWidth: 700,
    meshSize: 6000,
  },
  arctic: {
    frequency: 0.0006,
    amplitude: 600,
    octaves: 6,
    persistence: 0.5,
    lacunarity: 2.1,
    exponent: 1.3,
    ridgeMode: true,
    baseY: 0,
    flatRadius: 600,
    transitionWidth: 900,
    meshSize: 10000,
    // The ice shelf (biomes/arctic/shelfBreak.ts, #1384): a flat floor in the helix's basin and down the Yeti's valley,
    // which breaks into floes and black water at the airtime crest.
    ravines: [
      { ax: 1750, az: -930, bx: 1950, bz: -640, y: 25, halfWidth: 200, wall: 160 },
      { ax: 1950, az: -640, bx: 1940, bz: 620, y: 25, halfWidth: 170, wall: 180 },
    ],
  },
  volcanic: {
    frequency: 0.0006,
    amplitude: 250,
    octaves: 5,
    persistence: 0.5,
    lacunarity: 2.2,
    exponent: 1.3,
    ridgeMode: true,
    baseY: 0,
    flatRadius: 600,
    transitionWidth: 900,
    meshSize: 12000,
  },
  // The Climbing Gym draws the biome's `floor` (the hall's, with the Starr pit), never noise.
  gym: {
    // The hall's length (`GYM_SCALE` × 80 m): its 20-unit cells put a grid line on the Starr pit's edge.
    meshSize: 2560,
    authoredFloor: true,
  },
  // Neon Metropolis: flat streets out to the skyline, only a low swell far beyond it.
  city: {
    frequency: 0.0008,
    amplitude: 60,
    octaves: 5,
    persistence: 0.45,
    lacunarity: 2.2,
    exponent: 1.4,
    ridgeMode: false,
    baseY: 0,
    flatRadius: 2600,
    transitionWidth: 1200,
    meshSize: 6000,
  },
  // Jungle Ruins (#870): steep wooded hills close round the ride, the track's corridor carving the valleys it runs in.
  jungle: {
    frequency: 0.0011,
    amplitude: 380,
    octaves: 5,
    persistence: 0.45,
    lacunarity: 2.2,
    exponent: 1.2,
    ridgeMode: false,
    baseY: 0,
    flatRadius: 350,
    transitionWidth: 900,
    meshSize: 6000,
    // The temple's terrace (biomes/jungle/config.ts TEMPLE), ahead of the first drop in the hills beyond the ride, and the waterfall's.
    terraces: [
      { x: 700, z: -1900, y: 80, radius: 470, falloff: 320 },
      // The waterfall's pool (FALLS), right of the temple seen from the ride
      { x: 1350, z: -1350, y: 70, radius: 200, falloff: 260 },
    ],
    // The ravine level 8's ride jumps (biomes/jungle/config.ts RAVINE), across its run south down the east valley: deep,
    // with walls steep enough to take the cliff colour, so it reads as a gorge from the seat (#1228).
    ravines: [{ ax: 1350, az: -600, bx: 2250, bz: -470, y: -150, halfWidth: 85, wall: 55 }],
  },
  // Sky Harbour draws its floor, the cloud sea's flat top far under the ride (biomes/sky/cloudSea.ts) over a mesh
  // twice the fog's reach from anywhere the camera goes, so its edge never shows.
  sky: {
    meshSize: 16000,
    authoredFloor: true,
  },
  // Haunted Mine draws its biome's `floor`, never noise: this only sizes the floor mesh.
  mine: {
    meshSize: 6000,
    authoredFloor: true,
  },
}

/** Desert gets an extra macro-scale mesa layer */
function mesaNoise(x: number, z: number): number {
  const n = simplex2(x * 0.0003, z * 0.0003)
  // Step function: flat tops when noise > threshold
  const mesa = Math.max(0, n - 0.2) * 2.5
  return Math.min(mesa, 1) * 150
}

export type HeightFunction = (x: number, z: number) => number

/**
 * No ground over the straight line from (`ax`, `ay`, `az`) to (`bx`, `by`, `bz`), sampled at `samples` - 1 points between
 * them, nor within `margin` under it.
 */
export function sightClear(
  ground: HeightFunction, ax: number, ay: number, az: number, bx: number, by: number, bz: number, samples = 16, margin = 0,
): boolean {
  for (let k = 1; k < samples; k++) {
    const t = k / samples
    if (ground(ax + (bx - ax) * t, az + (bz - az) * t) + margin > ay + (by - ay) * t) return false
  }
  return true
}

/** Pre-sampled track point for terrain suppression */
export interface TrackSample {
  x: number
  y: number
  z: number
}

/** Hard clamp radius — terrain is always forced below track here */
const TRACK_HARD_RADIUS = 40
/** Soft blend radius — terrain transitions from suppressed to natural */
export const TRACK_SOFT_RADIUS = 120
/** Extra clearance below the track */
export const TRACK_CLEARANCE = 15

/**
 * Pre-sample a track curve to build a lookup table for terrain suppression.
 * Uses a simple interface so we don't import Three.js types here.
 */
export function sampleTrackPath(
  getPointAt: (t: number) => { x: number; y: number; z: number },
  sampleCount = 500,
): TrackSample[] {
  const samples: TrackSample[] = []
  for (let i = 0; i < sampleCount; i++) {
    const t = i / sampleCount
    const p = getPointAt(t)
    samples.push({ x: p.x, y: p.y, z: p.z })
  }
  return samples
}

/**
 * Creates a height function for the given biome terrain config.
 * If trackSamples is provided, terrain is suppressed near the track path
 * so the coaster never goes underground. Throws for an interior (`authoredFloor`): a level's ground
 * comes from `groundOf` (`worlds.ts`), which knows its floor.
 */
export function createHeightFunction(
  biome: BiomeType,
  trackSamples?: TrackSample[],
): HeightFunction {
  const config = BIOME_TERRAIN_CONFIGS[biome]
  if ('authoredFloor' in config) throw new Error(`${biome} has an authored floor: use groundOf`)

  return (x: number, z: number): number => {
    const dist = Math.sqrt(x * x + z * z)

    // Distance-based amplitude envelope: flat center, rising to full at edges
    let envelope: number
    if (dist < config.flatRadius) {
      envelope = 0
    } else if (dist < config.flatRadius + config.transitionWidth) {
      const t = (dist - config.flatRadius) / config.transitionWidth
      // Smooth ease-in curve
      envelope = t * t * (3 - 2 * t)
    } else {
      envelope = 1
    }

    // Multi-octave fractal noise
    let value = 0
    let amp = 1
    let freq = config.frequency
    let maxAmp = 0

    for (let o = 0; o < config.octaves; o++) {
      let n = simplex2(x * freq, z * freq)

      if (config.ridgeMode) {
        // Ridge noise: sharp peaks
        n = 1 - Math.abs(n)
        n = n * n // Sharpen ridges
      } else {
        // Regular noise: remap from [-1,1] to [0,1]
        n = (n + 1) * 0.5
      }

      value += n * amp
      maxAmp += amp
      amp *= config.persistence
      freq *= config.lacunarity
    }

    // Normalize to [0, 1]
    value /= maxAmp

    // Apply exponent for peak sharpness
    value = Math.pow(value, config.exponent)

    // Apply envelope and amplitude
    let height = value * config.amplitude * envelope + config.baseY

    // Desert mesa overlay
    if (biome === 'desert') {
      height += mesaNoise(x, z) * envelope
    }

    // Ensure flat center stays at base level
    if (envelope === 0) {
      height = config.baseY
    }

    if (config.terraces) height = onTerraces(config.terraces, x, z, height)
    if (config.ravines) height = inRavines(config.ravines, x, z, height)

    // --- Track corridor suppression ---
    // Find the lowest track Y among all nearby samples, then suppress terrain below it.
    // Two zones: hard clamp (inner) and smooth blend (outer).
    if (trackSamples) {
      const softR2 = TRACK_SOFT_RADIUS * TRACK_SOFT_RADIUS
      let minDist2D = Infinity
      let lowestTrackY = Infinity

      for (let i = 0; i < trackSamples.length; i++) {
        const s = trackSamples[i]
        const dx = x - s.x
        const dz = z - s.z
        const d2 = dx * dx + dz * dz
        if (d2 < softR2) {
          // Track the closest point AND the lowest track Y within range
          if (d2 < minDist2D) {
            minDist2D = d2
          }
          if (s.y < lowestTrackY) {
            lowestTrackY = s.y
          }
        }
      }

      if (minDist2D < softR2) {
        const dist2D = Math.sqrt(minDist2D)
        const maxAllowed = lowestTrackY - TRACK_CLEARANCE

        if (height > maxAllowed) {
          if (dist2D < TRACK_HARD_RADIUS) {
            // Hard zone: always clamp
            height = maxAllowed
          } else {
            // Soft zone: smooth blend from clamped to natural
            const blend = (dist2D - TRACK_HARD_RADIUS) / (TRACK_SOFT_RADIUS - TRACK_HARD_RADIUS)
            const smoothBlend = blend * blend * (3 - 2 * blend)
            height = maxAllowed + (height - maxAllowed) * smoothBlend
          }
        }
      }
    }

    return height
  }
}

/**
 * Compute terrain slope at a point (for slope-based coloring and tree rejection).
 * Returns slope angle in radians (0 = flat, PI/2 = vertical).
 */
export function getTerrainSlope(
  heightFn: HeightFunction,
  x: number,
  z: number,
  delta = 5,
): number {
  const h = heightFn(x, z)
  const hx = heightFn(x + delta, z)
  const hz = heightFn(x, z + delta)
  const dx = (hx - h) / delta
  const dz = (hz - h) / delta
  return Math.atan(Math.sqrt(dx * dx + dz * dz))
}

/** Segments per side of the rendered terrain mesh (BiomeEnvironment). */
export const TERRAIN_MESH_SEGMENTS = 128

/** Side length of the rendered terrain mesh for a biome. */
export function getTerrainMeshSize(biome: BiomeType): number {
  return BIOME_TERRAIN_CONFIGS[biome].meshSize
}

/**
 * Height of the terrain *as drawn*: the rendered mesh only samples `heightFn` at
 * its grid vertices (~47–94 units apart) and is linear in between, so on ridged
 * biomes it can differ from `heightFn` by tens of units. Anything that must sit
 * exactly on the visible ground (support-tower footings) should use this.
 * Matches THREE.PlaneGeometry's triangulation after rotateX(-PI/2).
 */
export function createTerrainSurface(
  heightFn: HeightFunction,
  size: number,
  segments = TERRAIN_MESH_SEGMENTS,
): HeightFunction {
  const n = segments + 1
  const cell = size / segments
  const half = size / 2
  const cache = new Float64Array(n * n).fill(NaN)
  const vertex = (ix: number, iz: number) => {
    const cx = Math.min(segments, Math.max(0, ix))
    const cz = Math.min(segments, Math.max(0, iz))
    const k = cz * n + cx
    let h = cache[k]
    if (Number.isNaN(h)) {
      h = heightFn(-half + cx * cell, -half + cz * cell)
      cache[k] = h
    }
    return h
  }
  return (x: number, z: number): number => {
    const gx = (x + half) / cell
    const gz = (z + half) / cell
    const ix = Math.floor(gx)
    const iz = Math.floor(gz)
    const fx = gx - ix
    const fz = gz - iz
    // PlaneGeometry splits each cell along the (ix, iz+1)–(ix+1, iz) diagonal.
    if (fx + fz <= 1) {
      const ha = vertex(ix, iz)
      return ha + (vertex(ix + 1, iz) - ha) * fx + (vertex(ix, iz + 1) - ha) * fz
    }
    const hc = vertex(ix + 1, iz + 1)
    return hc + (vertex(ix, iz + 1) - hc) * (1 - fx) + (vertex(ix + 1, iz) - hc) * (1 - fz)
  }
}
