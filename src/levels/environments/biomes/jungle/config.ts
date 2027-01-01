import * as THREE from 'three'
import { mergePainted } from '@/levels/environments/shared/paintedParts'
import type { BiomeTreeConfig, ColorRamp } from '@/levels/environments/shared/types'
import { getTrackDimensions } from '@/track/trackDimensions'
import { BIOME_TERRAIN_CONFIGS, type NoiseTerrainConfig } from '@/utils/terrainNoise'
import { wrapNormals } from './foliageGeometry'
import { leafCanopy } from './jungleShaders'

// Jungle Ruins (level8, #870): wooded hills steaming under a hazy sun, the ride in the valleys between them, a stepped
// temple and a waterfall on terraces cut into the hills ahead of the first drop.

/** Level 8's structure scale, and the rider's eye over the rails at it: the ride's build and its clearances share it. */
export const RIDE_SCALAR = 20
export const RIDE_EYE = getTrackDimensions({ scalar: RIDE_SCALAR }).eyeHeight

export const COLOR_RAMP: ColorRamp = {
  stops: [
    { height: 0.0, color: new THREE.Color(0x35603a) }, // valley floor: wet leaf litter under the canopy
    { height: 0.25, color: new THREE.Color(0x36703a) }, // undergrowth
    { height: 0.55, color: new THREE.Color(0x337040) }, // forested slopes
    { height: 0.85, color: new THREE.Color(0x4c8648) }, // hilltops
    { height: 1.0, color: new THREE.Color(0x76a052) }, // mossy crowns
  ],
  cliffColor: new THREE.Color(0x6a7560), // wet stone
}

/** An emergent tree's crown: a broad, flat-topped umbrella of leaf clumps (unit height, about two wide). */
function umbrellaCrown(): THREE.BufferGeometry {
  const clumps = [
    [0, 0.15, 0, 1],
    [0.55, 0, 0.2, 0.7],
    [-0.5, 0.02, 0.3, 0.65],
    [0.1, -0.02, -0.6, 0.7],
    [-0.35, 0.08, -0.4, 0.6],
  ].map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 0).scale(1, 0.45, 1).translate(x, y, z))
  return wrapNormals(mergePainted(clumps).scale(0.75, 1, 0.75), 0.4)
}

export const TREES: BiomeTreeConfig = {
  types: [
    // Emergents: tall, their flat crowns over the rest
    {
      trunkColor: '#6b5a44',
      canopyColors: (rng) => `hsl(${rng.range(92, 118)}, ${rng.range(55, 72)}%, ${rng.range(29, 39)}%)`,
      canopyGeoFactory: umbrellaCrown,
      canopyShading: leafCanopy,
      heightRange: [65, 95],
    },
    // The canopy layer: dense round crowns, darker and bluer
    {
      trunkColor: '#4a3a28',
      canopyColors: (rng) => `hsl(${rng.range(112, 140)}, ${rng.range(50, 68)}%, ${rng.range(23, 32)}%)`,
      canopyGeoFactory: () => wrapNormals(new THREE.DodecahedronGeometry()),
      canopyShading: leafCanopy,
      heightRange: [38, 62],
    },
  ],
  maxCount: 900,
  minRadius: 120,
  maxRadius: 3000,
  maxSlope: Math.PI / 3,
  fill: 0.12,
}

const TERRAIN = BIOME_TERRAIN_CONFIGS.jungle as NoiseTerrainConfig
/** The terraces the temple and the waterfall stand on. Apart from `TEMPLE` and `FALLS`, whose constants then pack as plain numbers (#3328). */
export const [TEMPLE_SITE, FALLS_SITE] = TERRAIN.terraces!

/** The ravine level 8's ride jumps (#1181): a gorge cut east–west across the east valley, its floor far under the rails. */
export const RAVINE = TERRAIN.ravines![0]

/** The stepped temple, the hero landmark (`templeGeometry.ts`): on its terrace, its stair turned to face the ride. */
export const TEMPLE = {
  /** Half the bottom tier's width. */
  base: 330,
  tiers: 7,
  tierHeight: 52,
} as const
/** Turned so the stair (+z of the model) faces the origin. */
export const TEMPLE_YAW = Math.atan2(-TEMPLE_SITE.x, -TEMPLE_SITE.z)

export type XZ = { x: number; z: number }

const TEMPLE_COS = Math.cos(TEMPLE_YAW)
const TEMPLE_SIN = Math.sin(TEMPLE_YAW)

/**
 * The temple's model frame in the world's, the one place it is written: the model stands at (`TEMPLE_SITE.x`, `TEMPLE_SITE.z`) turned
 * `rotateY(TEMPLE_YAW)` (`Features.tsx`, `TemplePassage.tsx`). `templeTurn` turns a direction, `templeToWorld` places a
 * point and `worldToTemple` is its inverse.
 */
export function templeTurn(x: number, z: number): XZ {
  return { x: x * TEMPLE_COS + z * TEMPLE_SIN, z: -x * TEMPLE_SIN + z * TEMPLE_COS }
}

export function templeToWorld(x: number, z: number): XZ {
  const d = templeTurn(x, z)
  return { x: TEMPLE_SITE.x + d.x, z: TEMPLE_SITE.z + d.z }
}

export function worldToTemple(x: number, z: number): XZ {
  const dx = x - TEMPLE_SITE.x
  const dz = z - TEMPLE_SITE.z
  return { x: dx * TEMPLE_COS - dz * TEMPLE_SIN, z: dx * TEMPLE_SIN + dz * TEMPLE_COS }
}

/** The temple's whole height, its shrine included. */
export const TEMPLE_HEIGHT = TEMPLE.tiers * TEMPLE.tierHeight + 110

/**
 * The far end of the finale's view (`bloom.ts` `CLEARING`), dead ahead of its long straight west, past where it turns for home: nothing
 * grown stands between it and the rider, so the temple guardian (level 8's boss, #1180) is seen whole. The hero temple is 2 km off,
 * 70–100° right of that view, so he wakes in a buried temple of his own, its top tier on his shoulders (`guardianAssets.ts`).
 */
export const GUARDIAN_SITE = { x: -700, z: -50 } as const
/**
 * Where it fights level 8's straight (#2507), `side` units left of the rails (negative: right) near their end: out of the ground
 * at `first`, across to `second`, then back (`near`), turned `turn` off the car (radians) so each bank shows another side of it (#2857).
 * An upright phone stands it `narrow` off them at `narrowX`, its glyphs in the frame and the crossing seen, and starts it from the other side,
 * where no tree hides them. On the ground (a wide view: `GUARDIAN_WIDE_SINK` in it) until its chest breaks, then sunk to `y`, its
 * eyes in the frame (`guardianMotion.test.ts`). `second` further right puts its chest glyph behind a tree, and the fight runs 3 s longer (#3144); `first`
 * nearer the rails puts one behind a tree for 1.6 s, and a phone's `near` further right puts an eye off the screen's edge and behind his arm (#3278).
 */
export const GUARDIAN_BANKS = {
  first: { x: 170, narrowX: 250, y: -200, side: 470, narrow: -100, turn: 0 },
  second: { x: 330, narrowX: 200, y: -280, side: -270, narrow: 190, turn: 0.25 },
  near: { x: 250, narrowX: 350, y: -280, side: 300, narrow: -50, turn: -0.2 },
} as const

/**
 * The dark ride's passage through the bottom tier (#1238), model frame: straight along x from the west face to the east,
 * centred on its middle (behind the stair, which stands from z = 82 forward), `halfWidth` either side, its floor the terrace's
 * ground and its roof `height` over it (the tier is `TEMPLE.tierHeight`): wide enough that a spider on a side wall
 * (`walls.ts`) is well clear of the car. Level 8's ride runs its rails `rail` over the floor (`jungleTrack.ts`).
 */
export const TEMPLE_PASSAGE = { halfWidth: 45, height: 44, rail: 12 } as const

/** The fallen giant over the cut to the temple (`fallenGiant.ts`, #3004): the arc distances of its roots and its broken end (16.1 to 17.1 s); longer, it hides the first snapjaws. */
export const FALLEN_GIANT = {
  from: 2625,
  to: 2880,
  /** Its underside over the rails, its trunk's radius at either end, and how far off the rails its middle starts and ends. */
  belly: 30,
  radius: [46, 37],
  askew: 10,
} as const

/** The Guardian's cloister over the helix (`cloister.ts`, #2951): the arc distances of its gate and its far end (36.6 to 37.5 s), and in how many bays. */
export const CLOISTER = {
  from: 7390,
  to: 7640,
  bays: 6,
  /** Its wall's and its columns' faces off the rails, and its roof's underside over them. */
  half: 34,
  roof: 48,
  /** No big leaves nearer the rails than this along it. */
  leaves: 72,
  /** How deep it stands in the lowest ground under it. */
  sink: 8,
} as const

/** Whether arc distance `s` is in the cloister, or `margin` short of it or past it: nothing else is built there. */
export function inCloister(s: number, margin = 0): boolean {
  return s > CLOISTER.from - margin && s < CLOISTER.to + margin
}

/** The waterfall: a cliff on the hills right of the temple, its fall into a pool on the second terrace. */
export const FALLS = {
  /** The lip's height over the pool. */
  drop: 340,
  width: 120,
} as const
/** The cliff stands behind the pool, away from the ride. */
export const FALLS_YAW = Math.atan2(-FALLS_SITE.x, -FALLS_SITE.z)

/** The cliff behind the pool, `FALLS_YAW` facing the ride: its centre and the radius its face stands at. */
export const CLIFF = {
  x: FALLS_SITE.x - Math.sin(FALLS_YAW) * 250,
  z: FALLS_SITE.z - Math.cos(FALLS_YAW) * 250,
} as const
export const CLIFF_RADIUS = 200
