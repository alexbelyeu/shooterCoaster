import { clamp01 } from '@/utils/ease'
import type { ArcTable } from '@/track/arcLength'
import { rideProfile, type RideSpeeds } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'
import { buildTrackIndex, trackFrameAt, type TrackIndex } from '@/levels/environments/shared/trackClearance'
import type { HeightFunction } from '@/utils/terrainNoise'
import { smoothstep } from '@/utils/ease'
import { createRng } from '@/utils/rng'
import { CLIFF, GUARDIAN_SITE, RIDE_EYE } from './config'
import { onTemple, type Firefly, type Prop, type Shaft } from './jungleLayout'

// The Bloom (#1418), level 8's mid-run twist, pure: the car's run through the temple wakes it. As the car leaves the
// passage's east door every glyph on the temple flares gold and its horn sounds, and over the next ~7 s, behind the falls
// and over the ravine, the jungle grows in round the ride: giant creepers heave up out of the valley floor and arch over the
// rails, flowers the size of the car open beside them and sun shafts fall through the gaps, a green nave the helix is ridden
// inside. The finale's straight stays open, the Guardian's clearing. Everything is placed once; the growth is a uniform.

/** Level seconds at the ride's own pace (`rideProfile`): the east door, grown, and the end of the nave (the helix's end, 40 s). */
export const BLOOM = { wake: 26, grown: 33, flare: 4, end: 39.5 } as const
/** The glyphs' glow once the flare has died down: the temple stays awake. */
export const GLYPH_REST = 0.35

/** The Bloom on ride distance (arc units from GO), so it plays the same every run and slows with the car. */
export interface BloomSpan {
  wake: number
  grown: number
  /** The glyphs' flare dies down to `GLYPH_REST` by here. */
  flareEnd: number
  /** The arches stand over this stretch: from the crest after the falls (where the growth is half-way) to the helix's end. */
  from: number
  to: number
}

export function bloomSpan(table: ArcTable, speeds: RideSpeeds): BloomSpan {
  const profile = rideProfile(table, speeds, BLOOM.end + 1)
  const at = (s: number) => riddenAt(profile, s)
  return {
    wake: at(BLOOM.wake),
    grown: at(BLOOM.grown),
    flareEnd: at(BLOOM.wake + BLOOM.flare),
    from: at((BLOOM.wake + BLOOM.grown) / 2),
    to: at(BLOOM.end),
  }
}

/** How grown the jungle is with the car `ridden` along: 0 before the east door, eased to 1 by `grown`, held. */
export function bloomGrowth(span: BloomSpan, ridden: number): number {
  return smoothstep((ridden - span.wake) / (span.grown - span.wake))
}

/** The temple's glyphs: unlit before the east door, flaring to 1 there, dying down to `GLYPH_REST` by `flareEnd`. */
export function glyphFlare(span: BloomSpan, ridden: number): number {
  if (ridden < span.wake) return 0
  return GLYPH_REST + (1 - GLYPH_REST) * (1 - smoothstep((ridden - span.wake) / (span.flareEnd - span.wake)))
}

/** Level seconds the Guardian's dusk comes in over (#2621): from his tell, through his climb out of the ground. */
export const GUARDIAN_DUSK = { from: 38, to: 43 } as const

/** How far the light has gone to the jungle's dusk (`DUSK`) at level second `t`. It stays gone after his fall. */
export function guardianDusk(t: number): number {
  return smoothstep((t - GUARDIAN_DUSK.from) / (GUARDIAN_DUSK.to - GUARDIAN_DUSK.from))
}

interface Vec3 {
  x: number
  y: number
  z: number
}

/**
 * The track's clearance envelope for anything grown: within `BLOOM_CLEAR.lateral` of any sample's rails in plan (the car,
 * its support towers under it), all of it stays `over` above the rider's eye. Outside it anything goes.
 */
export const BLOOM_CLEAR = { lateral: 22, over: 6 } as const

/** A creeper's leaves (`bloomGeometry.ts`): their length off it along the rails, their half-width and their droop (down per out). */
export const LEAF = { length: 7, width: 2.6, droop: 0.5 } as const
const LEAF_DROP = (LEAF.length * LEAF.droop) / Math.hypot(1, LEAF.droop)

/** Whether a creeper's point `p`, `r` thick, its leaves and all, is clear of every stretch of the ride (`BLOOM_CLEAR`). */
export function clearOfRide(index: TrackIndex, table: ArcTable, p: Vec3, r: number): boolean {
  const low = p.y - r - LEAF_DROP
  return !index.near(p.x, p.z, BLOOM_CLEAR.lateral + r + LEAF.length, (i) => low < table.y[i] + RIDE_EYE + BLOOM_CLEAR.over)
}

/**
 * The Guardian's clearing: the finale's line of sight from the helix's end west to the Guardian. Within `halfWidth` of it
 * (plan) nothing grown stands higher than `below` under the rider's eye there, so the helix's last arches are seen over.
 */
export const CLEARING = { halfWidth: 90, below: 25 } as const

/** Whether `p` stands in the clearing seen from `from` (the rails at the helix's end). */
export function inClearing(from: Vec3, p: Vec3): boolean {
  const dx = GUARDIAN_SITE.x - from.x
  const dz = GUARDIAN_SITE.z - from.z
  const u = clamp01(((p.x - from.x) * dx + (p.z - from.z) * dz) / (dx * dx + dz * dz))
  const off = Math.hypot(p.x - from.x - u * dx, p.z - from.z - u * dz)
  return off < CLEARING.halfWidth && p.y > from.y + RIDE_EYE - CLEARING.below
}

/** One creeper over the rails: its points from one foot over to the other, each `radius` thick, and each `grow` rank. */
export interface Arch {
  points: Vec3[]
  radius: number[]
  /** 0 at the feet to 1 at the crown, offset per arch: the order the creeper grows in (`bloomShaders`'s `aGrow`). */
  grow: number[]
}

/** Arc units between arches, their feet off the centreline, their crown over the rider's eye (raised by `lift` steps until the arch is clear) and their thickness. */
const ARCH = { spacing: 62, half: 52, crown: { min: 20, max: 30 }, lift: 6, lifts: 9, foot: 5.5, top: 1.8, segments: 16, footFlare: 8 } as const
/** The feet keep this far (plan) from every rail and support, and the arches this far from the cliff under the falls. */
const FOOT_OFF_RAILS = 18
const CLIFF_CLEAR = CLIFF.radius * 1.1 + 30

/** A rib from `feet[0]` up over `crown` and down to `feet[1]`: upright at the feet, round over the crown, a gothic nave's. */
function rib(feet: Vec3[], crown: number, offset: number): Arch {
  const arch: Arch = { points: [], radius: [], grow: [] }
  for (let k = 0; k <= ARCH.segments; k++) {
    const u = k / ARCH.segments
    const across = Math.abs(2 * u - 1)
    const footY = feet[0].y + (feet[1].y - feet[0].y) * u
    arch.points.push({
      x: feet[0].x + (feet[1].x - feet[0].x) * u,
      y: crown - (crown - footY) * across ** 2.6,
      z: feet[0].z + (feet[1].z - feet[0].z) * u,
    })
    arch.radius.push(ARCH.top + (ARCH.foot - ARCH.top) * across ** 1.5)
    arch.grow.push(offset + (1 - across) * (0.85 - offset))
  }
  return arch
}

/** Each point of `arch` and the middle of each of its segments, with its thickness. */
export function archSamples(arch: Arch): { p: Vec3; r: number }[] {
  const out = arch.points.map((p, i) => ({ p, r: arch.radius[i] }))
  for (let i = 1; i < arch.points.length; i++) {
    const [a, b] = [arch.points[i - 1], arch.points[i]]
    out.push({ p: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }, r: Math.max(arch.radius[i - 1], arch.radius[i]) })
  }
  return out
}

/**
 * The nave: an arch every `ARCH.spacing` from `span.from` to `span.to`, square across the rails, its feet on the ground
 * either side (in the ravine they stand on its floor), its crown over the rider, raised until it is clear of every stretch
 * of the ride's envelope (`clearOfRide`: the helix passes over and under itself). One that never is, or that stands in the
 * cliff or the temple or would block the Guardian's clearing, is left out.
 */
export function bloomArches(table: ArcTable, groundFn: HeightFunction, span: BloomSpan): Arch[] {
  const rng = createRng(14180)
  const index = buildTrackIndex(table)
  const sight = trackFrameAt(table, span.to)
  const arches: Arch[] = []
  for (let s = span.from; s < span.to; s += ARCH.spacing * (0.8 + rng() * 0.4)) {
    const f = trackFrameAt(table, s)
    const half = ARCH.half + rng() * 10
    const crown = f.y + RIDE_EYE + ARCH.crown.min + rng() * (ARCH.crown.max - ARCH.crown.min)
    // The feet a little either way along the rails, so the arch leans
    const lean = (rng() - 0.5) * 2 * ARCH.footFlare
    const offset = rng() * 0.15
    if (f.tx === 0 && f.tz === 0) continue
    // As wide as it can stand: narrower where a foot would land by other rails (the helix's other turn)
    const feet = [1, 0.7].map((w) =>
      [1, -1].map((k) => {
        const x = f.x - f.tz * half * w * k + f.tx * lean * k
        const z = f.z + f.tx * half * w * k + f.tz * lean * k
        return { x, y: groundFn(x, z) - 3, z }
      }),
    ).find((pair) => pair.every((p) => p.y < crown - 12 && !onTemple(p.x, p.z) && !index.near(p.x, p.z, FOOT_OFF_RAILS)))
    if (!feet) continue
    for (let lift = 0; lift < ARCH.lifts; lift++) {
      const arch = rib(feet, crown + lift * ARCH.lift, offset)
      const samples = archSamples(arch)
      if (samples.some(({ p }) => Math.hypot(p.x - CLIFF.x, p.z - CLIFF.z) < CLIFF_CLEAR || inClearing(sight, p))) break
      if (samples.every(({ p, r }) => clearOfRide(index, table, p, r))) {
        arches.push(arch)
        break
      }
    }
  }
  return arches
}

/** Flowers the size of the car (`scale`, the bloom's width; its petals reach `reach` of it from its middle) beside the rails under the nave, where the rider sees them. */
const FLOWERS = { spacing: 30, lateral: { min: 8, max: 22 }, below: 26, scale: { min: 9, max: 14 }, reach: 0.6 } as const

export interface Flower extends Prop {
  /** When it opens in the growth (`aGrow`): after the creepers have mostly risen. */
  grow: number
}

export function bloomFlowers(table: ArcTable, groundFn: HeightFunction, span: BloomSpan): Flower[] {
  const rng = createRng(14181)
  const index = buildTrackIndex(table)
  const sight = trackFrameAt(table, span.to)
  const out: Flower[] = []
  for (let s = span.from; s < span.to; s += FLOWERS.spacing * (0.7 + rng() * 0.6)) {
    const f = trackFrameAt(table, s)
    if (f.tx === 0 && f.tz === 0) continue
    const k = rng() < 0.5 ? 1 : -1
    const scale = FLOWERS.scale.min + rng() * (FLOWERS.scale.max - FLOWERS.scale.min)
    // Its petals' tips outside the envelope
    const d = BLOOM_CLEAR.lateral + FLOWERS.reach * scale + FLOWERS.lateral.min + rng() * (FLOWERS.lateral.max - FLOWERS.lateral.min)
    const x = f.x - f.tz * d * k
    const z = f.z + f.tx * d * k
    const y = groundFn(x, z)
    if (f.y - y > FLOWERS.below || y > f.y + RIDE_EYE || onTemple(x, z) || index.near(x, z, BLOOM_CLEAR.lateral + FLOWERS.reach * scale)) continue
    if (Math.hypot(x - CLIFF.x, z - CLIFF.z) < CLIFF_CLEAR || inClearing(sight, { x, y: y + 2 * FLOWERS.scale.max, z })) continue
    out.push({ x, y, z, yaw: rng() * Math.PI * 2, scale, grow: 0.5 + rng() * 0.35 })
  }
  return out
}

/** Sun shafts through the nave's gaps, by day: beside the rails between the arches, fading in with the growth. */
const SHAFTS = { count: 9, lateral: { min: 30, max: 90 } } as const

export function bloomShafts(table: ArcTable, groundFn: HeightFunction, span: BloomSpan): Shaft[] {
  const rng = createRng(14182)
  const index = buildTrackIndex(table)
  const out: Shaft[] = []
  for (let i = 0; i < SHAFTS.count; i++) {
    const f = trackFrameAt(table, span.from + ((i + 0.5) / SHAFTS.count) * (span.to - span.from))
    const k = i % 2 ? 1 : -1
    const d = SHAFTS.lateral.min + rng() * (SHAFTS.lateral.max - SHAFTS.lateral.min)
    const x = f.x - f.tz * d * k
    const z = f.z + f.tx * d * k
    if (index.near(x, z, SHAFTS.lateral.min - 10)) continue
    out.push({ x, y: groundFn(x, z), z, height: 220 + rng() * 80, width: 10 + rng() * 8 })
  }
  return out
}

/** The Night Ride's fireflies thicken in the grown nave: this many more, round the rider's eye along it. */
const NAVE_FLIES = { count: 320, min: 14, max: 70, band: 24 } as const

export function naveFireflies(table: ArcTable, groundFn: HeightFunction, span: BloomSpan): Firefly[] {
  const rng = createRng(14183)
  const index = buildTrackIndex(table)
  const out: Firefly[] = []
  for (let tries = 0; out.length < NAVE_FLIES.count && tries < NAVE_FLIES.count * 10; tries++) {
    const f = trackFrameAt(table, span.from + rng() * (span.to - span.from))
    const a = rng() * Math.PI * 2
    const d = NAVE_FLIES.min + rng() * (NAVE_FLIES.max - NAVE_FLIES.min)
    const x = f.x + Math.cos(a) * d
    const z = f.z + Math.sin(a) * d
    const y = Math.max(f.y + RIDE_EYE + (rng() - 0.5) * NAVE_FLIES.band, groundFn(x, z) + 4)
    if (index.near(x, z, NAVE_FLIES.min)) continue
    out.push({ x, y, z, phase: rng() })
  }
  return out
}
