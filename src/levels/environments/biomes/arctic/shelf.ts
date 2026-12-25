import { BIOME_TERRAIN_CONFIGS, type NoiseTerrainConfig } from '@/utils/terrainNoise'

/** The shelf break's figures (#1384), one const each and read as `SHELF.<name>` (`import * as SHELF`), so the minifier puts each in place: an object keeps every name in the world's chunk. */

/**
 * The airtime crest's second, where the shelf breaks: the ride (`arcticTrack.ts`) lands its crest on it. It lives here, not
 * there, so the world chunk doesn't pull in the ride builder (#1807).
 */
export const CREST_SECOND = 27

/** The shelf: the ravines' floors. */
export const SHELF_RAVINES = (BIOME_TERRAIN_CONFIGS.arctic as NoiseTerrainConfig).ravines!

/** The shelf's snow, and the sea over it once it breaks: high enough over the snow never to fight it for depth. */
export const floorY = SHELF_RAVINES[0].y
export const waterY = floorY + 4
/** A floe's height (half under the sea's surface) and the spacing of their grid. */
export const floeThickness = 3
/** Before the sea reaches it a floe sits this far under where it floats (its top 2 over the snow, clear of it for depth), and floats up as it comes in. */
export const floeRise = 3.5
/** How deep under the sea's surface what stands on the broken shelf stands (`STAND_Y`). */
export const wade = 1
export const cell = 38
/** Floes keep this far (horizontally) from the track, clear of its trestles. */
export const trackClear = 30
/** The crack starts at the crest and runs the shelf's length in `crackS`. */
export const crackAt = CREST_SECOND
export const crackS = 1.2
/** The sea opens out from the crack (to `revealReach` units from it) and the floes drift apart over `splitS` from `splitAt`. */
export const splitAt = CREST_SECOND + 0.7
export const splitS = 1.8
export const revealReach = 420
/** A floe starts this much bigger (the shelf still whole: no gap between them) and drifts `spread` units from the crack. */
export const closedScale = 1.35
export const spread = 9
