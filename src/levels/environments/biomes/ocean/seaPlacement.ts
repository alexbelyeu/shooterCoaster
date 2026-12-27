import type { ArcTable } from '@/track/arcLength'
import type { HeightFunction } from '@/utils/terrainNoise'
import { groundedBaseY, scatterNearTrack, trackExtent, type ScatterPoint } from '../../shared/trackScatter'
import { createRng } from '@/utils/rng'
import { KELP_HEIGHT, ROCK_FOOTPRINT, ROCK_HEIGHT, STACK_FOOTPRINT, STACK_HEIGHT } from './seaDimensions'
import { SUNKEN_CITY_POSITION } from './config'

/** Where the ocean props go (pure). The water surface is y = 0. */
export interface SeabedProp extends ScatterPoint {
  scale: number
  yaw: number
}

/** Highest drawn ground under a round footprint. */
export function maxGroundUnder(groundFn: HeightFunction, x: number, z: number, radius: number): number {
  let max = groundFn(x, z)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    max = Math.max(max, groundFn(x + Math.cos(a) * radius, z + Math.sin(a) * radius))
  }
  return max
}

/** Eight stacks round a track of `extent`. The whole footprint must be at least 6 under the surface, so each stands in open water. */
function placeSeaStacks(groundFn: HeightFunction, extent: number, avoid: readonly { x: number; z: number; r: number }[]): SeabedProp[] {
  const rng = createRng(21)
  const out: SeabedProp[] = []
  for (let attempts = 0; out.length < 8 && attempts < 640; attempts++) {
    const theta = rng() * Math.PI * 2
    const r = extent * 1.3 + rng() * (extent * 2.3 - extent * 1.3)
    const x = Math.cos(theta) * r
    const z = Math.sin(theta) * r
    const scale = 0.85 + rng() * 0.5
    const radius = STACK_FOOTPRINT * scale
    if (out.some((p) => Math.hypot(p.x - x, p.z - z) < 380)) continue
    if (avoid.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + radius)) continue
    if (maxGroundUnder(groundFn, x, z, radius) > -6) continue
    out.push({ x, y: groundedBaseY(groundFn, x, z, radius, 4), z, scale, yaw: rng() * Math.PI * 2 })
  }
  return out
}

/** 18 rocks breaking the surface near the rails, each scaled so its top lands 5–22 above the water, whatever the depth. */
function placeBreachingRocks(groundFn: HeightFunction, track: ArcTable, extent: number): SeabedProp[] {
  const rng = createRng(2101)
  const candidates = scatterNearTrack({
    count: 72,
    track,
    minDist: 90,
    maxDist: 450,
    maxRadius: extent * 1.15,
    heightFn: groundFn,
    maxSlope: Math.PI / 3,
    bias: 1.4,
    rng,
  })
  const out: SeabedProp[] = []
  for (const p of candidates) {
    if (out.length === 18) break
    if (out.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 70)) continue
    const top = 5 + rng() * 17
    // Two passes: the footprint (and so the base) depends on the scale.
    let base = 0
    let scale = 1
    for (let pass = 0; pass < 2; pass++) {
      base = groundedBaseY(groundFn, p.x, p.z, ROCK_FOOTPRINT * scale, 3)
      scale = (top - base) / ROCK_HEIGHT
    }
    if (maxGroundUnder(groundFn, p.x, p.z, ROCK_FOOTPRINT * scale) > -10) continue
    out.push({ x: p.x, y: base, z: p.z, scale, yaw: rng() * Math.PI * 2 })
  }
  return out
}

/** The Maelstrom's throat (level 3's `mechanics.maelstrom`): it falls almost to the lagoon's floor, so no reef stands here to poke through it. */
export const THROAT = { x: 170, z: -30, r: 90 } as const

/** `count` corals or kelps near the rails, on ground under `maxGroundY`, each between `minScale` and `minScale + scaleSpan`. */
function placeReef(
  groundFn: HeightFunction, track: ArcTable, extent: number,
  count: number, minDist: number, maxGroundY: number, minScale: number, scaleSpan: number, seed: number,
): SeabedProp[] {
  const rng = createRng(seed)
  return scatterNearTrack({
    count: count * 2,
    track,
    minDist,
    maxDist: 600,
    maxRadius: extent * 1.25,
    heightFn: groundFn,
    maxSlope: Math.PI / 5,
    bias: 1.2,
    rng,
  })
    .filter((p) => p.y <= maxGroundY)
    .slice(0, count)
    .map((p) => ({ x: p.x, y: p.y - 1, z: p.z, scale: minScale + rng() * scaleSpan, yaw: rng() * Math.PI * 2 }))
    .filter((p) => Math.hypot(p.x - THROAT.x, p.z - THROAT.z) > THROAT.r)
}

/** `speed` in rad/s; its sign is the direction of travel. */
export interface GullOrbit {
  cx: number
  cz: number
  radius: number
  y: number
  speed: number
  phase: number
}

const KELP_TIP_DEPTH = 6

/** Either side of the first lift's top (#2413): the wreck's bow is wedged between them and the rider climbs through the gap. */
export const LIFT_STACKS: readonly SeabedProp[] = [
  { x: 95, y: -44, z: 412, scale: 0.95, yaw: 4.6 },
  { x: 150, y: -44, z: 288, scale: 1, yaw: 1.5 },
]

export interface OceanLayout {
  stacks: SeabedProp[]
  rocks: SeabedProp[]
  gulls: GullOrbit[]
  coral: SeabedProp[]
  kelp: SeabedProp[]
}

/** Seeded: the same layout every run. `avoid` keeps stacks off landmarks. */
export function layoutOcean(
  groundFn: HeightFunction,
  track: ArcTable,
  avoid: readonly { x: number; z: number; r: number }[],
): OceanLayout {
  const extent = trackExtent(track)
  const stacks = placeSeaStacks(groundFn, extent, avoid)
  const rocks = placeBreachingRocks(groundFn, track, extent)
  // Three flocks, circling the stacks nearest the ride; further out they shrink to specks.
  const nearest = [...stacks].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))
  const rng = createRng(2102)
  const gulls = Array.from({ length: 10 }, (_, i): GullOrbit => {
    const s = nearest[i % 3]
    return {
      cx: s.x + (rng() - 0.5) * 40,
      cz: s.z + (rng() - 0.5) * 40,
      radius: 70 + rng() * 90,
      y: s.y + STACK_HEIGHT * s.scale + 30 + rng() * 70,
      speed: (i % 3 === 1 ? -1 : 1) * (0.25 + rng() * 0.2),
      phase: rng() * Math.PI * 2,
    }
  })
  const coral = placeReef(groundFn, track, extent, 110, 30, -15, 1, 0.9, 2103)
  const kelp = placeReef(groundFn, track, extent, 90, 40, -20, 0.8, 0.4, 2104)
    .map((p) => ({ ...p, scale: Math.min(p.scale, (-KELP_TIP_DEPTH - p.y) / KELP_HEIGHT) }))
  return { stacks: [...stacks, ...LIFT_STACKS], rocks, gulls, coral, kelp }
}

const SUNKEN_CITY_AVOID = [{ x: SUNKEN_CITY_POSITION[0], z: SUNKEN_CITY_POSITION[2], r: 320 }]
const layoutCache = new WeakMap<ArcTable, { groundFn: HeightFunction; layout: OceanLayout }>()

/** The level's layout (stacks kept off the sunken city), built once per track and ground: the decorations and the Kraken share it. */
export function oceanLayout(groundFn: HeightFunction, track: ArcTable): OceanLayout {
  const cached = layoutCache.get(track)
  if (cached?.groundFn === groundFn) return cached.layout
  const layout = layoutOcean(groundFn, track, SUNKEN_CITY_AVOID)
  layoutCache.set(track, { groundFn, layout })
  return layout
}

/** Footprints of everything standing out of the water (stacks, breaching rocks), for things rising beside them. */
export function seaObstacles(layout: OceanLayout): { x: number; z: number; r: number }[] {
  const round = (footprint: number) => ({ x, z, scale }: SeabedProp) => ({ x, z, r: footprint * scale })
  return [...layout.stacks.map(round(STACK_FOOTPRINT)), ...layout.rocks.map(round(ROCK_FOOTPRINT))]
}
