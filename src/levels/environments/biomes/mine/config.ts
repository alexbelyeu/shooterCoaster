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

/** The cave floor's height; the lake's bed sinks below the water (`LAKE_SURFACE`) inside `LAKE`. */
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

/**
 * The great geode round the spire's foot (#1340): a hollow shell broken open at the top, its inside lined with violet
 * crystals; `radius` across and `height` up from its centre, which stands `lift` over the floor; the rock `thick`.
 * Inside the helix's 220.
 */
export const GEODE = { radius: 125, height: 150, lift: 25, thick: 12 } as const

/** The geode's notch: how wide (radians either side of the side it faces) and how deep it cuts the rim. */
const NOTCH = { half: 0.5, depth: 0.4 } as const

/**
 * The geode's broken rim, as the height on its unit shell (-1 its foot, 1 its crown) the rock reaches round azimuth `a`:
 * jagged all round, notched down on the side facing the ride's straight (`facing`), so the rider sees in.
 */
export function geodeRim(a: number, facing: number): number {
  const off = Math.abs(Math.atan2(Math.sin(a - facing), Math.cos(a - facing)))
  const notch = off < NOTCH.half ? NOTCH.depth * (1 - off / NOTCH.half) : 0
  return 0.38 + 0.12 * Math.sin(3 * a + 1) + 0.07 * Math.sin(7 * a + 2) - notch
}

/** The geode's centre. */
export const GEODE_CENTRE: readonly [number, number, number] = [SPIRE.x, FLOOR_Y + GEODE.lift, SPIRE.z]

/**
 * The lake's surface: brimming just under the floor's lip, so a rider low beside it sees across it (sunk to y = 0 the
 * shore hid it), and how far in from its ellipse (`lakeDepthShare`) the shore meets it.
 */
export const LAKE_SURFACE = { y: FLOOR_Y - 2, shore: 0.025 } as const

/** The crystal cavern: the hall's north-east, where the clusters crowd the walls, the floor and the lake shore. */
export const CAVERN = { minX: 200, maxX: HALL.halfWidth, minZ: -HALL.halfDepth, maxZ: 400 } as const

/** The headframe's wheel, hung over the shaft just past the lift's crest: what the rider looks up at on the climb and drops under. */
export const HEADFRAME = { x: -1100, y: 780, z: 480, radius: 95 } as const
/** The pulley blocks on the headframe's chains: its wheel's shape at this much of its size. */
export const PULLEY_SCALE = 0.13

/** The side rail beside the drift (#1339): `offset` to the car's right, from `start` units past the drift's foot, `length` long. */
export const SIDE_RAIL = { offset: 64, gauge: 7, start: 200, length: 900 } as const

/** Room round the rails on the helix's last turns for the Wyrm's coils (#1414): no prop inside it (`mineTrack.test.ts`). */
export const COIL_CLEARANCE = 90

/**
 * The Ghost Shift's machines (#1411), out on the cavern's floor clear of the line to the waves (`mineTrack.test.ts`): a loop
 * of old track on the dry rock right of the car's way in, its carts rolling round it at `speed` with a skeleton in each;
 * and the ore stamp at the lake's edge ahead and left, its `heads` pounding in turn on the score's beat, each dropping `drop`.
 */
export const CART_LOOP = { x: -620, z: -820, rx: 150, rz: 100, carts: 3, speed: 55 } as const
export const ORE_STAMP = { x: 740, z: -600, yaw: -0.6, heads: 3, gap: 16, height: 70, drop: 22 } as const

export const HALL_COLORS = {
  rock: 0x4a3c3a,
  rockDark: 0x1c1720,
  timber: 0x6b4a2e,
  lantern: 0xffb45a,
  crystalCyan: 0x52e8ff,
  crystalViolet: 0xb46cff,
  /** The geode's singing crystal (#1413), paler than the rest. */
  crystalSinging: 0xb8f6ff,
  cart: 0x5a4a40,
} as const
