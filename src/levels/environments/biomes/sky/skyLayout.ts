import type { ArcTable } from '@/track/arcLength'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { createRng } from '@/utils/rng'
import { CLOUD_Y, HARBOUR, ISLAND_SIDES, ISLANDS } from './config'

// Where Sky Harbour's islands float (#1172), pure: Harbour Island under the station, then seeded islands beside the ride
// and out to the fog, none over the rails or into each other, some pouring a waterfall off their edge into the cloud sea,
// and loose rocks drifting round them.

/** How far under the turf's top the floor lies there: the station's rails, 11.5 over the turf at their lowest, keep `TRACK_CLEARANCE` over the floor. */
const TURF_SINK = 5

/** Within Harbour Island's turf (unrotated): inside its 14-gon's top face. */
export function onHarbourTurf(x: number, z: number): boolean {
  const dx = x - HARBOUR.x
  const dz = z - HARBOUR.z
  const side = (2 * Math.PI) / ISLAND_SIDES
  const off = (((Math.atan2(dx, dz) % side) + side) % side) - side / 2
  return Math.hypot(dx, dz) < (HARBOUR.radius * Math.cos(side / 2)) / Math.cos(off)
}

/**
 * Sky Harbour's floor and its ground as drawn (`index.ts`): Harbour Island's turf, the cloud sea's top everywhere else, so
 * the track's towers there stand on the turf. The terrain mesh is built from it too, and the cloud shader (`cloudSea.ts`)
 * presses the harbour's plateau back down into the sea.
 */
export function skyFloor(x: number, z: number): number {
  return onHarbourTurf(x, z) ? HARBOUR.top - TURF_SINK : CLOUD_Y
}

export interface Island {
  x: number
  z: number
  /** The turf's height. */
  top: number
  radius: number
  yaw: number
}

export interface Waterfall {
  x: number
  z: number
  top: number
  width: number
  /** Down to the cloud sea's top. */
  length: number
  /** Facing out from its island (radians about y, the fall's +z). */
  yaw: number
}

export interface FloatingRock {
  x: number
  y: number
  z: number
  size: number
  yaw: number
}

export interface SkyLayout {
  islands: Island[]
  falls: Waterfall[]
  rocks: FloatingRock[]
}

/** Space between two islands' edges. */
const ISLAND_GAP = 80
/** Half the islands sit beside the ride, within this of the rails past their own edge; the rest out to the ring. */
const NEAR_TRACK = 700
const FALL_SHARE = 0.4
const ROCKS_PER_ISLAND = 3

export function skyLayout(track: ArcTable): SkyLayout {
  const rng = createRng(9172)
  const index = buildTrackIndex(track)
  const range = (r: readonly [number, number]) => r[0] + rng() * (r[1] - r[0])
  const islands: Island[] = [{ x: HARBOUR.x, z: HARBOUR.z, top: HARBOUR.top, radius: HARBOUR.radius, yaw: 0 }]
  const clear = (x: number, z: number, radius: number) =>
    !index.near(x, z, radius + ISLANDS.offTrack) &&
    islands.every((o) => Math.hypot(o.x - x, o.z - z) > o.radius + radius + ISLAND_GAP)

  for (let tries = 0; islands.length <= ISLANDS.count && tries < ISLANDS.count * 40; tries++) {
    const radius = range(ISLANDS.radius)
    let x: number
    let z: number
    if (islands.length % 2) {
      const i = Math.floor(rng() * track.count)
      const a = rng() * Math.PI * 2
      const d = radius + ISLANDS.offTrack + rng() * NEAR_TRACK
      x = track.x[i] + Math.cos(a) * d
      z = track.z[i] + Math.sin(a) * d
    } else {
      const a = rng() * Math.PI * 2
      const d = range(ISLANDS.ring)
      x = Math.cos(a) * d
      z = Math.sin(a) * d
    }
    if (!clear(x, z, radius)) continue
    islands.push({ x, z, top: CLOUD_Y + range(ISLANDS.height), radius, yaw: rng() * Math.PI * 2 })
  }

  const falls: Waterfall[] = []
  const rocks: FloatingRock[] = []
  for (const isle of islands.slice(1)) {
    if (rng() < FALL_SHARE) {
      const a = rng() * Math.PI * 2
      const edge = isle.radius * 0.92
      falls.push({
        x: isle.x + Math.sin(a) * edge,
        z: isle.z + Math.cos(a) * edge,
        top: isle.top - 2,
        width: isle.radius * (0.12 + rng() * 0.1),
        length: isle.top - CLOUD_Y + 20,
        yaw: a,
      })
    }
    for (let k = 0; k < ROCKS_PER_ISLAND; k++) {
      const a = rng() * Math.PI * 2
      const d = isle.radius * (1.15 + rng() * 0.6)
      const x = isle.x + Math.sin(a) * d
      const z = isle.z + Math.cos(a) * d
      const size = 10 + rng() * 26
      if (index.near(x, z, size + ISLANDS.offTrack)) continue
      rocks.push({ x, y: isle.top - isle.radius * (0.1 + rng() * 0.6), z, size, yaw: rng() * Math.PI * 2 })
    }
  }
  return { islands, falls, rocks }
}
