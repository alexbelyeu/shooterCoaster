import * as THREE from 'three'
import type { ColorRamp } from '../../shared/types'

// Sampled by |y| / max|y| (≈ 236): the seabed (y = -40) shares a stop with land at y = +40, so it is a teal-green that works as both.
export const COLOR_RAMP: ColorRamp = {
  stops: [
    [0.0, 0xcdb985],  // beach / shallow sand
    [0.05, 0xa9a77c], // wet sand
    [0.12, 0x467f66], // seagrass / scrub
    [0.17, 0x36705e], // lagoon floor
    [0.3, 0x6a9a4a],  // island grass
    [0.55, 0x5d8442], // island greenery
    [0.75, 0x6e685a], // volcanic rock
    [1.0, 0x4a463e],  // dark volcanic peak
  ].map(([height, hex]) => ({ height, color: new THREE.Color(hex) })),
  cliffColor: new THREE.Color(0x4f4a40),
}

/** Ocean has no trees (the level's treeCount is ignored). */
export const TREES = null

/** In open water past the ride's south-west corner, dead ahead up the camelback (#2360). Sea stacks keep clear of it. */
export const SUNKEN_CITY_POSITION: [number, number, number] = [-870, -15, -490]
