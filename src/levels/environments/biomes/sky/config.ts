import * as THREE from 'three'
import type { ColorRamp } from '@/levels/environments/shared/types'

// Sky Harbour (#1172): floating islands at dawn over a sea of cloud. There is no ground: the world's floor is the cloud
// sea's top (`CLOUD_Y`), far under the ride, and everything solid floats on islands.

/** The cloud sea's top: the world's floor (`index.ts` `floor`), drawn by the terrain mesh in the cloud shader (`cloudSea.ts`). */
export const CLOUD_Y = -260
/** The towers' legs fade out over this much above it (`BiomeDefinition.towerHaze`, #1555). */
export const TOWER_FADE = 120

/** The cloud sea's colours: lit tops (peach in the low sun), the hollows between billows, and the far sea that fog takes over. */
export const CLOUD = {
  lit: 0xfff0e2,
  shade: 0xb9b4d6,
  far: 0xf3c9b4,
} as const

/** The cloud sea once the sun breaks out behind the Kite Fortress (#2622): gold tops, long blue shadows. */
export const GOLD_CLOUD = { lit: 0xe89a44, shade: 0x2a3c84 } as const

/** Unused by the cloud shader (it ignores vertex colours) but every biome has one: the cloud sea's own colours. */
export const COLOR_RAMP: ColorRamp = {
  stops: [
    { height: 0, color: new THREE.Color(CLOUD.shade) },
    { height: 1, color: new THREE.Color(CLOUD.lit) },
  ],
  cliffColor: new THREE.Color(CLOUD.shade),
}

/**
 * Harbour Island, where the ride starts: the station on its turf, the lighthouse on its north-east point and the mooring
 * mast on its west edge with an airship tied to it. `top` is its turf, `depth` how far its stone hangs under that.
 */
export const HARBOUR = { x: -40, z: 220, radius: 560, top: 0, depth: 520 } as const

/** The station on Harbour Island's east shore, heading west (`skyTrack.ts`), on its pier (`skyGeometry.ts`). */
export const STATION = { x: 480, y: HARBOUR.top + 12, z: 440 } as const

/** The lighthouse on Harbour Island's north-east point (2× what feels right, the level-design skill): a white tower in red bands. */
export const LIGHTHOUSE = { x: 300, z: -90, height: 300, radius: 34 } as const

/**
 * The mooring mast on Harbour Island's west edge and the airship moored to its head by three lines (`airshipRelease.ts`),
 * riding in the wind off the island: its nose `lines` along its tail's heading from the mast head, ahead and right of the
 * corkscrew so the rider sees its shackles (#1399). `yaw` turns the nose (+z of its geometry) round y.
 */
export const MAST = { x: -520, z: 380, height: 230 } as const
export const AIRSHIP = { length: 420, radius: 62, yaw: 2.85, lines: 240 } as const

/**
 * The islands Sky Harbour's ride is built round (#1175), placed before the seeded ones (`skyLayout.ts`), yaw 0. `FALL_ISLE`
 * pours its waterfall (`fall`: its width, the turf's share) off its west edge beside the climb out of the cloud deck, the
 * near miss; the `JUMP_ISLES` hold the jump's ramps on their turf, the gap between them over the cloud sea. `skyTrack.ts`
 * aims the climb at the first and the jump at `JUMP_GAP`, `skyTrack.test.ts` holds both.
 */
export const RIDE_LINE_X = 200
export const FALL_ISLE = { x: RIDE_LINE_X + 44 + 0.92 * 170, z: -1600, top: 170, radius: 170, fall: 0.3 } as const
export const JUMP_GAP = { x: -440, z: -1100 } as const
export const JUMP_ISLES = [
  { x: JUMP_GAP.x, z: JUMP_GAP.z - 330, top: 20, radius: 170 },
  { x: JUMP_GAP.x, z: JUMP_GAP.z + 330, top: 20, radius: 170 },
] as const

/** The floating islands round the ride (`skyLayout.ts`): hills of turf on stone keels, none over the rails. */
/** The islands' turf is a prism of this many sides (`skyGeometry.ts` `islandGeometry`), a corner at yaw 0 straight along +z. */
export const ISLAND_SIDES = 14

export const ISLANDS = {
  count: 30,
  /** Their size range (the turf's radius). */
  radius: [90, 300] as const,
  /** Their turf, above the cloud sea's top. */
  height: [120, 520] as const,
  /** Kept this far (plus their radius) off the rails, in plan. */
  offTrack: 90,
  /** From the origin: beyond the harbour, out to the fog. */
  ring: [700, 3600] as const,
} as const

/** The skyline (#1754): islands past the seeded ones out to the fog's far edge (4200), so land shows at several depths. */
export const FAR_ISLANDS = {
  count: 22,
  radius: [180, 420] as const,
  height: [110, 640] as const,
  ring: [2600, 4300] as const,
} as const

/** Island colours: the turf, its sunlit edge, the stone keel lit and in shade; the hills' turf in its hollows and on its crowns, and a worn path (#1839). A constant each: as one object the build keeps it whole (#2943). */
export const ISLAND_TURF = 0x6fa046
export const ISLAND_HOLLOW = 0x4b7a30
export const ISLAND_CROWN = 0x9cc45a
export const ISLAND_PATH = 0xb4a46e
export const ISLAND_TURF_EDGE = 0x8dbb55
export const ISLAND_STONE = 0xb08d74
export const ISLAND_KEEL = 0x6a5a66

/** Where the intro's tour and the results orbit look: the lighthouse. */
export const LANDMARK_SITE = { x: LIGHTHOUSE.x, z: LIGHTHOUSE.z } as const
