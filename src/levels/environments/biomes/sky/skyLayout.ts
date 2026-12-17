import type { ArcTable } from '@/track/arcLength'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { createRng } from '@/utils/rng'
import { CLOUD_Y, FAR_ISLANDS, FALL_ISLE, HARBOUR, ISLAND_SIDES, ISLANDS, JUMP_ISLES } from './config'

// Where Sky Harbour's islands float (#1172), pure: Harbour Island under the station, the ride's own islands (#1175: the
// waterfall beside the climb out of the cloud deck, the two the jump's ramps stand on), then seeded islands beside the ride
// and out to the fog, none over the rails or into each other, some pouring a waterfall off their edge into the cloud sea,
// and loose rocks drifting round them.

/** How far under the turf's top the floor lies there: the station's rails, 11.5 over the turf at their lowest, keep `TRACK_CLEARANCE` over the floor. */
const TURF_SINK = 5
/** How far a fall runs on under the cloud sea's top, so once the clouds part it thins to spray in the air, not on the old cloud line (#1555). */
export const FALL_HANG = 240

/** Within an unrotated island's turf: inside its 14-gon's top face. */
export function onTurf(isle: { x: number; z: number; radius: number }, x: number, z: number): boolean {
  const dx = x - isle.x
  const dz = z - isle.z
  const side = (2 * Math.PI) / ISLAND_SIDES
  const off = (((Math.atan2(dx, dz) % side) + side) % side) - side / 2
  return Math.hypot(dx, dz) < (isle.radius * Math.cos(side / 2)) / Math.cos(off)
}

export const onHarbourTurf = (x: number, z: number): boolean => onTurf(HARBOUR, x, z)

/**
 * Sky Harbour's floor and its ground as drawn (`index.ts`): Harbour Island's turf and the jump's islands' (#1175), the
 * cloud sea's top everywhere else, so the track's towers there stand on the turf. The terrain mesh is built from it too,
 * and the cloud shader (`cloudSea.ts`) presses those plateaus back down into the sea.
 */
export function skyFloor(x: number, z: number): number {
  if (onHarbourTurf(x, z)) return HARBOUR.top - TURF_SINK
  const isle = JUMP_ISLES.find((i) => onTurf(i, x, z))
  return isle ? isle.top - TURF_SINK : CLOUD_Y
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
  /** Down past the cloud sea's top by `FALL_HANG`. */
  length: number
  /** Facing out from its island (radians about y, the fall's +z). */
  yaw: number
  /** Its island, in `SkyLayout.islands`. */
  isle: number
}

export interface FloatingRock {
  x: number
  y: number
  z: number
  size: number
  yaw: number
}

export interface SkyLayout {
  /** The harbour, the ride's islands, the seeded ones, then the skyline's (from `skyline`). */
  islands: Island[]
  /** Where the seeded islands start in `islands`, after the harbour and the ride's own. */
  seeded: number
  /** Where the skyline's islands start in `islands`. */
  skyline: number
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
  const islands: Island[] = [HARBOUR, FALL_ISLE, ...JUMP_ISLES].map(({ x, z, top, radius }) => ({ x, z, top, radius, yaw: 0 }))
  const seeded = islands.length
  const clear = (x: number, z: number, radius: number) =>
    !index.near(x, z, radius + ISLANDS.offTrack) &&
    islands.every((o) => Math.hypot(o.x - x, o.z - z) > o.radius + radius + ISLAND_GAP)

  for (let tries = 0; islands.length < seeded + ISLANDS.count && tries < ISLANDS.count * 40; tries++) {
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
  const fall = (n: number, a: number, width: number) => {
    const isle = islands[n]
    const edge = isle.radius * 0.92
    falls.push({
      x: isle.x + Math.sin(a) * edge,
      z: isle.z + Math.cos(a) * edge,
      top: isle.top - 2,
      width: isle.radius * width,
      length: isle.top - CLOUD_Y + FALL_HANG,
      yaw: a,
      isle: n,
    })
  }
  // FALL_ISLE's pours off its west edge, towards the climb
  fall(1, -Math.PI / 2, FALL_ISLE.fall)
  for (const [n, isle] of islands.entries()) {
    if (n === 0) continue
    if (n >= seeded && rng() < FALL_SHARE) fall(n, rng() * Math.PI * 2, 0.12 + rng() * 0.1)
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
  // The skyline (#1754), after the rest so their seeds and places stay as they were
  const skyline = islands.length
  const far = createRng(1754)
  const farRange = (r: readonly [number, number], t = far()) => r[0] + t * (r[1] - r[0])
  for (let tries = 0; islands.length < skyline + FAR_ISLANDS.count && tries < FAR_ISLANDS.count * 40; tries++) {
    const a = far() * Math.PI * 2
    const t = far()
    const d = farRange(FAR_ISLANDS.ring, t)
    // Further out, bigger: the far tier reads as land through the fog
    const radius = farRange(FAR_ISLANDS.radius, Math.min(1, t * 0.7 + far() * 0.5))
    const x = Math.cos(a) * d
    const z = Math.sin(a) * d
    if (!clear(x, z, radius)) continue
    islands.push({ x, z, top: CLOUD_Y + farRange(FAR_ISLANDS.height), radius, yaw: far() * Math.PI * 2 })
  }
  return { islands, seeded, skyline, falls, rocks }
}

/** The biggest island the Kite Fortress's claws carry off (#1531); it comes down to the rock it drops (`ROC_CARRY.rockRadius`, 90) as it comes up. */
export const CARRIED_MAX_RADIUS = 170

/**
 * The islands the Kite Fortress carries off in its finale (#1531), one per breakable span (`spans`, arc shares in ride
 * order), in that order: for each, the small seeded island (no bigger than `CARRIED_MAX_RADIUS`) ahead of the span's start
 * on the ride's heading there, so the rider sees it go, whose middle is nearest the span's rails, each a different one.
 * Their indices in `layout.islands`; the sky's Features draws them (and their waterfalls) apart.
 */
export function carriedIslands(layout: SkyLayout, track: ArcTable, spans: readonly { from: number; to: number }[]): number[] {
  const picked: number[] = []
  const last = track.count - 1
  for (const span of spans) {
    const from = span.from * track.length
    const to = span.to * track.length
    let first = 0
    while (first < last - 1 && track.s[first] < from) first++
    const hx = track.x[first + 1] - track.x[first]
    const hz = track.z[first + 1] - track.z[first]
    let best = -1
    let bestD = Infinity
    for (let n = layout.seeded; n < layout.skyline; n++) {
      const isle = layout.islands[n]
      const ahead = (isle.x - track.x[first]) * hx + (isle.z - track.z[first]) * hz > 0
      if (isle.radius > CARRIED_MAX_RADIUS || !ahead || picked.includes(n)) continue
      for (let i = first; i <= last && track.s[i] <= to; i++) {
        const d = Math.hypot(track.x[i] - isle.x, track.z[i] - isle.z)
        if (d < bestD) {
          bestD = d
          best = n
        }
      }
    }
    if (best >= 0) picked.push(best)
  }
  return picked
}
