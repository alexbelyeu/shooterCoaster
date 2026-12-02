import * as THREE from 'three'
import type { ColorRamp } from '@/levels/environments/shared/types'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { PlacementBounds } from '@/entities/spawning/spawnPlacement'

// Haunted Mine (#1184), north being -z: every place the ride and the props agree on; `mineTrack.test.ts` holds the
// ride clear of them.

/** The cave's floor (the terrain mesh): dark wet rock, the lake bed darker under the water. */
export const COLOR_RAMP: ColorRamp = {
  stops: [
    { height: -60, color: new THREE.Color(0x0e0c14) },
    { height: 0, color: new THREE.Color(0x3a3036) },
    { height: 20, color: new THREE.Color(0x5a4a42) },
  ],
  cliffColor: new THREE.Color(0x5a4a42),
}

/** The hall's inside (world units, centred on the origin): it holds the whole track, towers and ride. */
export const HALL = { halfWidth: 2300, halfDepth: 2000, height: 1150 } as const

/** Enemies keep this far inside the walls and under the roof. */
const HALL_INSET = 120

export const HALL_BOUNDS: PlacementBounds = {
  minX: -HALL.halfWidth + HALL_INSET,
  maxX: HALL.halfWidth - HALL_INSET,
  minZ: -HALL.halfDepth + HALL_INSET,
  maxZ: HALL.halfDepth - HALL_INSET,
  maxY: HALL.height - HALL_INSET,
}

/** The cave floor's height; the lake's bed sinks below the water (y = 0, the Ocean's water plane) inside `LAKE`. */
export const FLOOR_Y = 20

/** The underground lake: an ellipse in the loop's middle, its bed `depth` under the water at the centre. */
export const LAKE = { x: 150, z: -150, rx: 650, rz: 760, depth: 55 } as const

/** How far inside the lake's ellipse a point is: 0 on the shore, 1 at the centre, negative outside. */
export function lakeDepthShare(x: number, z: number): number {
  return 1 - Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz)
}

/** The floor: flat rock at `FLOOR_Y`, shelving into the lake's bowl over its outer quarter. */
export const hallFloor: HeightFunction = (x, z) => {
  const t = Math.min(1, Math.max(0, lakeDepthShare(x, z) / 0.25))
  const s = t * t * (3 - 2 * t)
  return FLOOR_Y - s * (FLOOR_Y + LAKE.depth)
}

/** The crystal spire the helix circles: the cavern's hero, the cold key light. */
export const SPIRE = { x: 1270, z: -60, height: 520, radius: 70 } as const

/** The crystal cavern: the hall's north-east, where the clusters crowd the walls, the floor and the lake shore. */
export const CAVERN = { minX: 200, maxX: HALL.halfWidth, minZ: -HALL.halfDepth, maxZ: 400 } as const

/** The headframe's wheel, hung over the shaft just past the lift's crest: what the rider looks up at on the climb and drops under. */
export const HEADFRAME = { x: -1100, y: 780, z: 480, radius: 95 } as const

/** The side rail beside the drift (#1339): `offset` to the car's right, from `start` units past the drift's foot, `length` long. */
export const SIDE_RAIL = { offset: 64, gauge: 7, start: 200, length: 900 } as const

/** Room round the rails on the helix's last turns for the Wyrm's coils (#1414): no prop inside it (`mineTrack.test.ts`). */
export const COIL_CLEARANCE = 90

export const HALL_COLORS = {
  rock: 0x4a3c3a,
  rockDark: 0x1c1720,
  timber: 0x6b4a2e,
  lantern: 0xffb45a,
  crystalCyan: 0x52e8ff,
  crystalViolet: 0xb46cff,
  cart: 0x5a4a40,
} as const
