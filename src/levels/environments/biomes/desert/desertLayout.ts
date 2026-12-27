import type { ArcTable } from '@/track/arcLength'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { RockRing } from '../../shared/ringedRock'
import { buildTrackIndex, trackFrameAt } from '../../shared/trackClearance'
import { groundedBaseY, trackExtent } from '../../shared/trackScatter'
import { createRng } from '@/utils/rng'
import { CANYON_MESAS, LANDMARK_FOOTPRINTS } from './landmarks'

/** Where the desert's mesas and dust devils go (pure, unit-tested against the level 2 track). */

// Talus apron, a cliff with a ledge, a narrower top tier, flat top. Scale 1.
export const MESA_RINGS: readonly RockRing[] = [
  { y: 0, r: 140 },
  { y: 45, r: 112 },
  { y: 70, r: 100 },
  { y: 115, r: 97, ox: 2 },
  { y: 165, r: 94, ox: 3 },
  { y: 165, r: 78, ox: 6, oz: 4 },
  { y: 210, r: 75, ox: 6, oz: 4 },
  { y: 250, r: 72, ox: 7, oz: 5 },
  { y: 250, r: 60, ox: 10, oz: 2 },
  { y: 300, r: 57, ox: 10, oz: 2 },
]
export const MESA_JITTER = 0.08
export const MESA_HEIGHT = 300
export const MESA_FOOTPRINT = MESA_RINGS[0].r * (1 + MESA_JITTER)
/** The cliff's foot above the talus apron and the flat top (scale 1): the sun-flare occluder's cone. */
export const MESA_CLIFF_RADIUS = MESA_RINGS[2].r
export const MESA_TOP_RADIUS = MESA_RINGS[MESA_RINGS.length - 1].r
/** The contact shadow reaches halfway down the talus apron. */
export const MESA_SHADOW_RADIUS = (MESA_RINGS[0].r + MESA_CLIFF_RADIUS) / 2

export interface Mesa {
  x: number
  y: number
  z: number
  scale: number
  yaw: number
}

/** The mesas placed at random: how many, the gap to the track (its towers reach the ground, and the ride threads between them) and to each other. */
const MESAS = 5
const MESA_CLEARANCE = 60
const MESA_MAX_GAP = 320
const MESA_SPACING = 520

/** The canyon's mesas (#864), placed by hand, then the random ones clear of them. */
function placeMesas(groundFn: HeightFunction, track: ArcTable): Mesa[] {
  const rng = createRng(24)
  const extent = trackExtent(track)
  const index = buildTrackIndex(track)
  const out: Mesa[] = CANYON_MESAS.map(({ x, z }) => ({ x, y: groundedBaseY(groundFn, x, z, MESA_FOOTPRINT, 6), z, scale: 1, yaw: 0 }))
  for (let attempts = 0; out.length < MESAS + CANYON_MESAS.length && attempts < MESAS * 200; attempts++) {
    const theta = rng() * Math.PI * 2
    const r = extent * (0.6 + rng() * 0.7)
    const x = Math.cos(theta) * r
    const z = Math.sin(theta) * r
    const scale = 0.85 + rng() * 0.35
    const reach = MESA_FOOTPRINT * scale
    if (out.some((m) => Math.hypot(m.x - x, m.z - z) < MESA_SPACING)) continue
    if (LANDMARK_FOOTPRINTS.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + reach)) continue
    if (index.near(x, z, reach + MESA_CLEARANCE)) continue
    if (!index.near(x, z, reach + MESA_MAX_GAP)) continue
    const y = groundedBaseY(groundFn, x, z, reach, 6)
    if (groundFn(x, z) - y > MESA_HEIGHT * scale * 0.33) continue
    out.push({ x, y, z, scale, yaw: rng() * Math.PI * 2 })
  }
  return out
}

export interface DustDevil {
  cx: number
  cz: number
  /** The foot stays within hypot(driftX, driftZ) of (cx, cz). */
  driftX: number
  driftZ: number
  driftSpeed: number
  phase: number
  height: number
  /** Radius at the top; the foot is a fifth of it. */
  radius: number
  spin: number
}

const DEVILS = 4
const DRIFT = 90
/** Beyond the drift circle; must cover the column's lean + top radius (DustDevils.tsx, ~95). */
const DEVIL_CLEARANCE = 120

/** Spread evenly along the ride, alternating sides, so one is in view most of the time. */
function placeDustDevils(track: ArcTable, mesas: readonly Mesa[]): DustDevil[] {
  const rng = createRng(2301)
  const avoid = desertObstacles(mesas)
  const index = buildTrackIndex(track)
  const out: DustDevil[] = []
  for (let i = 0; i < DEVILS; i++) {
    for (let attempt = 0; attempt < 24; attempt++) {
      const along = ((i + 0.3 + rng() * 0.4) / DEVILS) * track.length
      const f = trackFrameAt(track, along)
      if (f.tx === 0 && f.tz === 0) continue
      const side = (i + attempt) % 2 === 0 ? 1 : -1
      const d = 260 + rng() * 220
      const cx = f.x - f.tz * d * side
      const cz = f.z + f.tx * d * side
      if (index.near(cx, cz, DRIFT + DEVIL_CLEARANCE)) continue
      if (avoid.some((c) => Math.hypot(c.x - cx, c.z - cz) < c.r + DRIFT + 40)) continue
      if (out.some((o) => Math.hypot(o.cx - cx, o.cz - cz) < DRIFT * 3)) continue
      const a = rng() * Math.PI * 2
      out.push({
        cx,
        cz,
        driftX: Math.cos(a) * DRIFT,
        driftZ: Math.sin(a) * DRIFT,
        driftSpeed: 0.12 + rng() * 0.1,
        phase: rng() * Math.PI * 2,
        height: 200 + rng() * 90,
        radius: 34 + rng() * 14,
        spin: (rng() < 0.5 ? -1 : 1) * (2.2 + rng() * 1.2),
      })
      break
    }
  }
  return out
}

/** Column foot at time `t` (s): two slow sines, never further than the drift from the centre. */
export function dustDevilCenter(d: DustDevil, t: number, out: { x: number; z: number }): void {
  const a = d.phase + d.driftSpeed * t
  const s = 0.8 * Math.sin(a)
  const c = 0.6 * Math.cos(a * 0.6 + d.phase)
  out.x = d.cx + d.driftX * s - d.driftZ * c
  out.z = d.cz + d.driftZ * s + d.driftX * c
}

export interface DesertLayout {
  mesas: Mesa[]
  devils: DustDevil[]
}

/** The mesas as XZ circles up to their `top`. */
export function mesaObstacles(mesas: readonly Mesa[]) {
  return mesas.map(({ x, y, z, scale }) => ({ x, z, r: MESA_FOOTPRINT * scale, top: y + MESA_HEIGHT * scale }))
}

/** Landmarks and mesas as XZ circles, for anything that must keep off them. */
export function desertObstacles(mesas: readonly Mesa[]): { x: number; z: number; r: number }[] {
  return [...LANDMARK_FOOTPRINTS, ...mesaObstacles(mesas)]
}

export function layoutDesert(groundFn: HeightFunction, track: ArcTable): DesertLayout {
  const mesas = placeMesas(groundFn, track)
  return { mesas, devils: placeDustDevils(track, mesas) }
}
