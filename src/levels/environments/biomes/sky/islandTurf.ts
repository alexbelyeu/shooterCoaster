import type { TrackIndex } from '@/levels/environments/shared/trackClearance'
import { clamp01, smoothstep } from '@/utils/ease'
import { createRng } from '@/utils/rng'
import { ISLAND_SIDES, LIGHTHOUSE, MAST, STATION } from './config'
import { BUILDINGS, footprint, QUAY_HALF, type SkyDressing } from './skyDressing'
import { harbourShore, type Island, type SkyLayout } from './skyLayout'

// Sky Harbour's turf as grass on a hill (#1839), pure: each island's top is a subdivided 14-gon over its keel
// (`skyGeometry.ts` `turfGeometry`), raised in a crown and a few hummocks that fall to nothing at the rim. Everything
// standing on the turf stands on a flat spot at its top: every prop's footprint, the harbour's lighthouse, mast and
// pier, and the rails' strip. The turf only rises, never dips below the top, so nothing on it can float. Harbour
// Island's town is joined by worn paths from the pier.

/** Something standing on the turf: flat at the island's top out to `r` (and over every mesh cell that reaches in). */
export interface TurfSpot {
  x: number
  z: number
  r: number
}

export interface TurfMesh {
  /** x, y, z per vertex, in world units. */
  positions: Float32Array
  /** How high the turf stands over the top there, in island radii. */
  rise: Float32Array
  /** 1 on a worn path, 0 off one. */
  worn: Float32Array
  index: Uint32Array
}

/** The crown's, the rolling swells' and each hummock's height, in island radii. */
const CROWN = 0.03
const ROLL = 0.025
const HUMMOCK = 0.025
/** The relief fades to nothing from this far out (in radii) to the rim. */
const RIM_FADE = 0.82
/** The rails' strip kept flat, in plan: the station, its pier and the supports stand in it. */
const TRACK_FLAT = 34
/** A worn path's half-width. */
const PATH_HALF = 12

type Segment = [number, number, number, number]

/** A minimum spanning tree over `nodes` (Prim's), as segments: paths that join the lot without a ring road. */
export function pathNetwork(nodes: readonly { x: number; z: number }[]): Segment[] {
  const out: Segment[] = []
  const tree = [nodes[0]]
  const rest = nodes.slice(1)
  while (rest.length > 0) {
    let best: [number, number, number] = [Infinity, 0, 0]
    tree.forEach((a, i) => rest.forEach((b, j) => {
      const d = Math.hypot(a.x - b.x, a.z - b.z)
      if (d < best[0]) best = [d, i, j]
    }))
    const [, i, j] = best
    out.push([tree[i].x, tree[i].z, rest[j].x, rest[j].z])
    tree.push(...rest.splice(j, 1))
  }
  return out
}

function segmentDistance(x: number, z: number, [ax, az, bx, bz]: Segment): number {
  const dx = bx - ax
  const dz = bz - az
  const t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))
  return Math.hypot(x - ax - dx * t, z - az - dz * t)
}

/**
 * One island's turf: `rings` rings of a subdivided 14-gon (ring k has 14k vertices along the sides, `14 * rings²`
 * triangles), turned by the island's yaw so its rim lies on the keel's turf band. A spot is flat over every cell that
 * reaches into it, so the drawn turf under it is flat too. `shore` pulls its rim in (Harbour Island's bay).
 */
export function islandTurf(isle: Island, rings: number, spots: readonly TurfSpot[], track: TrackIndex, seed: number, paths: readonly Segment[] = [], shore?: (u: number, w: number) => number): TurfMesh {
  const rng = createRng(seed)
  const R = isle.radius
  const cell = (1.3 / rings) * R
  // The crown, then four hummocks: (u, w) in radii, size, height
  const bumps = [[(rng() - 0.5) * 0.4, (rng() - 0.5) * 0.4, 0.9 + rng() * 0.3, CROWN]]
  for (let k = 0; k < 4; k++) {
    const a = rng() * Math.PI * 2
    const d = 0.15 + rng() * 0.65
    bumps.push([Math.sin(a) * d, Math.cos(a) * d, 0.14 + rng() * 0.16, HUMMOCK * (0.45 + rng() * 0.55)])
  }
  // Three swells across the island at odd bearings and wavelengths, so their crests never line up into rows
  const swells = [0, 1, 2].map(() => {
    const a = rng() * Math.PI
    const k = (2 * Math.PI) / (0.4 + rng() * 0.3)
    return [Math.sin(a) * k, Math.cos(a) * k, rng() * Math.PI * 2]
  })
  const count = 1 + 7 * rings * (rings + 1)
  const positions = new Float32Array(count * 3)
  const rise = new Float32Array(count)
  const worn = new Float32Array(count)
  const cos = Math.cos(isle.yaw)
  const sin = Math.sin(isle.yaw)
  const side = (2 * Math.PI) / ISLAND_SIDES
  let v = 0
  const vertex = (u: number, w: number, ring: number) => {
    // Turned as `yawScaleMatrix` turns the keel: about +y by the island's yaw
    const reach = (shore?.(u, w) ?? 1) * R
    const x = isle.x + (cos * u + sin * w) * reach
    const z = isle.z + (-sin * u + cos * w) * reach
    let flat = track.near(x, z, TRACK_FLAT + cell) ? 0 : track.near(x, z, TRACK_FLAT + 1.5 * cell) ? 0.5 : 1
    for (const s of spots) flat = Math.min(flat, smoothstep((Math.hypot(x - s.x, z - s.z) - s.r - cell) / (cell / 2)))
    let relief = 0
    for (const [bu, bw, size, h] of bumps) relief += h * Math.max(0, 1 - ((u - bu) ** 2 + (w - bw) ** 2) / size ** 2) ** 2
    for (const [du, dw, phase] of swells) relief += (ROLL / 6) * (1 + Math.sin(du * u + dw * w + phase))
    rise[v] = relief * flat * (1 - smoothstep((ring / rings - RIM_FADE) / (1 - RIM_FADE)))
    positions.set([x, isle.top + rise[v] * R, z], v * 3)
    if (paths.length > 0) worn[v] = 1 - smoothstep((Math.min(...paths.map((p) => segmentDistance(x, z, p))) - PATH_HALF) / cell)
    v++
  }
  vertex(0, 0, 0)
  // Ring k starts at vertex 1 + 7k(k - 1); between rings k - 1 and k each side takes 2k - 1 triangles, all facing up
  const index: number[] = []
  for (let k = 1; k <= rings; k++) {
    const a = (i: number) => 1 + 7 * k * (k - 1) + (i % (ISLAND_SIDES * k))
    const b = (i: number) => (k === 1 ? 0 : 1 + 7 * (k - 1) * (k - 2) + (i % (ISLAND_SIDES * (k - 1))))
    for (let s = 0; s < ISLAND_SIDES; s++) {
      for (let i = 0; i < k; i++) {
        const t = i / k
        const u = Math.sin(s * side) * (1 - t) + Math.sin((s + 1) * side) * t
        const w = Math.cos(s * side) * (1 - t) + Math.cos((s + 1) * side) * t
        vertex((u * k) / rings, (w * k) / rings, k)
        const o = s * k + i
        const p = s * (k - 1) + i
        index.push(a(o), a(o + 1), b(p))
        if (i < k - 1) index.push(b(p), a(o + 1), b(p + 1))
      }
    }
  }
  return { positions, rise, worn, index: new Uint32Array(index) }
}

/**
 * Every island's turf but the ones the Kite Fortress carries off (`carried`, drawn with their own flat top): the spots
 * are the props standing on its top, plus the lighthouse's footing and the mooring mast on Harbour Island, whose
 * buildings, lighthouse and mast are joined to the pier by worn paths. Harbour Island's town is in the ride's opening
 * shot (30 rings); the skyline is far off in the fog (2).
 */
export function skyTurf(layout: SkyLayout, { props, quay }: SkyDressing, track: TrackIndex, carried: readonly number[] = []): TurfMesh[] {
  return layout.islands.flatMap((isle, n) => {
    if (carried.includes(n)) return []
    const mine = props.filter((p) => footprint(p) > 0 && p.y === isle.top && Math.hypot(p.x - isle.x, p.z - isle.z) < isle.radius * 1.02)
    const spots = mine.map((p) => ({ x: p.x, z: p.z, r: footprint(p) }))
    if (n > 0) return [islandTurf(isle, n < layout.skyline ? 5 : 2, spots, track, 1839 + n)]
    const harbour = [{ x: LIGHTHOUSE.x, z: LIGHTHOUSE.z, r: LIGHTHOUSE.radius * 2.3 }, { x: MAST.x, z: MAST.z, r: 18 }]
    const deck = quay.map(({ x, z }) => ({ x, z, r: QUAY_HALF }))
    const paths = pathNetwork([{ x: STATION.x - 50, z: STATION.z }, ...harbour, ...mine.filter((p) => BUILDINGS.includes(p.kind))])
    return [islandTurf(isle, 30, [...spots, ...harbour, ...deck], track, 1839, paths, harbourShore)]
  })
}
