import * as THREE from 'three'
import type { ColorRamp } from '@/levels/environments/shared/types'
import { type HeightFunction, segmentDistance } from '@/utils/terrainNoise'
import { smoothstep } from '@/utils/ease'
import type { PlacementBounds } from '@/entities/spawning/placementBounds'

// Haunted Mine (#1184), north being -z: every place the ride and the props agree on; `mineTrack.test.ts` holds the
// ride clear of them.

/** The cave's floor (the terrain mesh): one dark rock, paler on the lake's banks; `floorMaterial` draws its form (#2257). */
export const COLOR_RAMP: ColorRamp = {
  stops: [{ height: 0, color: new THREE.Color(0x52464e) }],
  cliffColor: new THREE.Color(0x7a6658),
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

/** The ride's line west out of the station. */
export const STATION_Z = 1250

/** The underground lake: an ellipse in the loop's middle, its bed `depth` under the water at the centre. */
export const LAKE = { x: 150, z: -150, rx: 650, rz: 760, depth: 55 } as const

/** How far inside the lake's ellipse a point is: 0 on the shore, 1 at the centre, negative outside. */
export function lakeDepthShare(x: number, z: number): number {
  return 1 - Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz)
}

/** How far in from the shore (in `lakeDepthShare`) the car's bow wave grows to full: about 90 units of track (#2811). */
const WAKE_FADE = 0.12

/** How strong the car's bow wave is at a point: 0 off the lake and on its shore, 1 well out on the water. */
export function wakeStrength(x: number, z: number): number {
  return smoothstep(lakeDepthShare(x, z) / WAKE_FADE)
}

/**
 * The old stope (#2776): the drift's straight crosses this pit, worked out from under it, on its timber sets' long posts;
 * a squared-off hole (centre, half sizes) `depth` deep, clear of the cart spurs either side.
 */
export const STOPE = { x: -1105, z: -500, rx: 190, rz: 180, depth: 240 } as const

/** How far inside the stope's rim a point is: 0 on the rim, 1 at the middle, negative outside. */
export function stopeShare(x: number, z: number): number {
  return 1 - (((x - STOPE.x) / STOPE.rx) ** 4 + ((z - STOPE.z) / STOPE.rz) ** 4) ** 0.25
}

/** The floor: rock at `FLOOR_Y` heaved into `rubble`, shelving into the lake's bowl over its outer quarter and falling into the stope. */
export const hallFloor: HeightFunction = (x, z) => {
  const s = smoothstep(lakeDepthShare(x, z) / 0.25)
  return FLOOR_Y - s * (FLOOR_Y + LAKE.depth) + (1 - s) * rubble(x, z) - STOPE.depth * smoothstep(stopeShare(x, z) / 0.15)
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

/**
 * The side rail beside the drift (#1339): `offset` to the car's right, from `start` units past the drift's foot, `length`
 * long. Its carts wait close enough to the foot that the rider sees them, a frame tall, as the car comes out of the drop (#2173).
 */
export const SIDE_RAIL = { offset: 64, gauge: 7, start: 60, length: 1020 } as const

/** Room round the rails on the helix's last turns for the Wyrm's coils (#1414): no prop inside it (`mineTrack.test.ts`). */
export const COIL_CLEARANCE = 90

/**
 * The Ghost Shift's machines (#1411), on the cavern's floor clear of the line (`ghostShift.test.ts`): the cart loop and the
 * ore stamp. The carts go `pace` radians round their loop for each unit the car rides (~55 units a second at its ~190).
 */
export const CART_LOOP = { x: -620, z: -820, rx: 150, rz: 100, carts: 2, pace: 0.0024 } as const
export const ORE_STAMP = { x: 740, z: -600, yaw: -0.6, heads: 3, gap: 16, height: 70, drop: 22 } as const

/**
 * The floor's low rubble (#1840): up to `height` over `FLOOR_Y`, none within `flat` of the machines and the spire's foot,
 * nor within `clear` of the `lane` (the ride's line along the floor, from the station to the helix), rising
 * to full over the next `rise`; its swells `shift`ed so none lies on the cart spurs' rails (`mineFloor.test.ts`).
 */
export const RUBBLE = {
  height: 10,
  shift: [350, 210],
  clear: 40,
  rise: 120,
  lane: [
    [200, 1205],
    [-1100, 1205],
    [-1100, 350],
    [-1170, -60],
    [-1100, -560],
    [-1045, -932],
    [-1059, -1300],
    [-729, -1441],
    [-469, -1176],
    [120, -181],
    [472, -60],
    [854, -88],
    [1130, -348],
  ] as [number, number][],
  flat: [
    [CART_LOOP.x, CART_LOOP.z, 260],
    [ORE_STAMP.x, ORE_STAMP.z, 150],
    [SPIRE.x, SPIRE.z, 330],
  ],
} as const

/** The rubble's height over `FLOOR_Y` at (x, z): two crossed swells, only their crests above the floor. */
export function rubble(x: number, z: number): number {
  const lane = RUBBLE.lane
  const flat = RUBBLE.flat
  const clear = RUBBLE.clear
  const rise = RUBBLE.rise
  const shift = RUBBLE.shift
  const height = RUBBLE.height
  let k = 1
  for (const [fx, fz, r] of flat) k = Math.min(k, Math.max(0, (Math.hypot(x - fx, z - fz) - r) / r))
  for (let i = 1; i < lane.length; i++) k = Math.min(k, Math.max(0, (segmentDistance(x, z, ...lane[i - 1], ...lane[i]) - clear) / rise))
  x += shift[0]
  z += shift[1]
  return height * k * Math.max(0, Math.sin(x * 0.009 + 1.7 * Math.sin(z * 0.004)) * Math.sin(z * 0.008 + 1.3 * Math.sin(x * 0.005)) - 0.3)
}

export const HALL_COLORS = {
  rock: 0x4a3c3a,
  rockDark: 0x1c1720,
  timber: 0x6b4a2e,
  lantern: 0xffb45a,
  moonlight: 0x8fb4e8,
  crystalCyan: 0x52e8ff,
  crystalViolet: 0xb46cff,
  /** The geode's singing crystal (#1413), paler than the rest. */
  crystalSinging: 0xb8f6ff,
  cart: 0x5a4a40,
} as const
