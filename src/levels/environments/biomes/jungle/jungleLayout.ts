import { particleShare } from '@/canvas/graphicsQuality'
import type { ArcTable } from '@/track/arcLength'
import { buildTrackIndex, trackFrameAt, type TrackIndex } from '@/levels/environments/shared/trackClearance'
import { scatterNearTrack, type ScatterPoint } from '@/levels/environments/shared/trackScatter'
import type { HeightFunction } from '@/utils/terrainNoise'
import { createRng } from '@/utils/rng'
import { CLOISTER, inCloister, FALLS_SITE, RAVINE, RIDE_EYE, TEMPLE, TEMPLE_SITE, TEMPLE_YAW, worldToTemple } from './config'
import { pathDistance } from './foliage'
import type { Billboard } from '../../shared/billboards'

// Where Jungle Ruins' scenery stands (#870, #1193), pure: the mist in the valleys and the trench, the undergrowth on
// the trench walls, the vine gates over the rails, the ruins beside the ride and the god rays where the canopy opens.

/** Scenery stands this far outside the temple's footprint: none in its stone or in the dark passage through it (#1238). */
const TEMPLE_KEEP_OUT = 40

/** Whether (x, z) is within `margin` of the temple's bottom tier (`TEMPLE.base` either side, in its turned frame). */
export function onTemple(x: number, z: number, margin = TEMPLE_KEEP_OUT): boolean {
  const m = worldToTemple(x, z)
  const reach = TEMPLE.base + margin
  return Math.abs(m.x) < reach && Math.abs(m.z) < reach
}

/** How far a ruin wall's masonry goes down behind its foot (a hillside falls away along it), and back from its face. */
export const RUIN_BURY = 260
export const RUIN_DEPTH = 30

/** Only where the ride runs low: the valleys. */
const MIST_TRACK_BELOW = 80
/** Each figure its least and how much more a bank may have; `min` / `max` are its distance off the rails. */
interface MistScatter {
  count: number
  min: number
  max: number
  lift: readonly [number, number]
  halfWidth: readonly [number, number]
  halfHeight: readonly [number, number]
}
/** Never over the rails, so a bank never veils the rider's targets. */
export const VALLEY_MIST: MistScatter = { count: 34, min: 160, max: 520, lift: [30, 25], halfWidth: [160, 140], halfHeight: [45, 25] }
/** The trench's own mist (#1193): low and thin along its walls, still off the rails. */
export const TRENCH_MIST: MistScatter = { count: 30, min: 70, max: 130, lift: [12, 8], halfWidth: [90, 60], halfHeight: [18, 8] }
/**
 * The ravine's mist (#1228): a bank every `step` down its floor, risen to just under its rims, so the gorge reads from
 * the seat as a pale band across the view between its stone walls; none within `clear` of the rails the jump crosses on.
 * A bank tops out at `y + halfHeight`, or `rim` under the lower rim or the rails over it where those run lower (level 8's
 * ride carves its trench through the ravine's south rim and runs along it at ~100–130, #1238).
 */
export const RAVINE_MIST = { step: 55, clear: 70, y: 40, halfHeight: 100, halfWidth: 140, rim: 12 }

/** The ravine's banks, its line's ends included, the ones over the rails left out. */
export function ravineMist(track: ArcTable, index: TrackIndex, groundFn: HeightFunction): Billboard[] {
  const [dx, dz] = [RAVINE.bx - RAVINE.ax, RAVINE.bz - RAVINE.az]
  const length = Math.hypot(dx, dz)
  const n = Math.round(length / RAVINE_MIST.step)
  // The rims, across the line from its floor
  const [rx, rz] = [(-dz / length) * (RAVINE.halfWidth + RAVINE.wall), (dx / length) * (RAVINE.halfWidth + RAVINE.wall)]
  const banks: Billboard[] = []
  for (let k = 0; k <= n; k++) {
    const [x, z] = [RAVINE.ax + (dx * k) / n, RAVINE.az + (dz * k) / n]
    if (index.near(x, z, RAVINE_MIST.clear)) continue
    let top = Math.min(groundFn(x + rx, z + rz), groundFn(x - rx, z - rz))
    for (let i = 0; i < track.count; i++) {
      if (Math.hypot(track.x[i] - x, track.z[i] - z) < RAVINE_MIST.halfWidth) top = Math.min(top, track.y[i])
    }
    const y = Math.min(RAVINE_MIST.y, top - RAVINE_MIST.rim - RAVINE_MIST.halfHeight)
    banks.push({ x, y, z, halfWidth: RAVINE_MIST.halfWidth, halfHeight: RAVINE_MIST.halfHeight })
  }
  return banks
}

export function mistBanks(track: ArcTable, groundFn: HeightFunction): Billboard[] {
  const rng = createRng(8701)
  const index = buildTrackIndex(track)
  const banks: Billboard[] = []
  const scatter = ({ count, min, max, lift, halfWidth, halfHeight }: MistScatter) => {
    const end = banks.length + count
    const within = ([least, more]: readonly [number, number]) => least + rng() * more
    for (let tries = 0; banks.length < end && tries < count * 30; tries++) {
      const i = Math.floor(rng() * track.count)
      if (track.y[i] > MIST_TRACK_BELOW) continue
      const a = rng() * Math.PI * 2
      const d = min + rng() * (max - min)
      const x = track.x[i] + Math.cos(a) * d
      const z = track.z[i] + Math.sin(a) * d
      if (index.near(x, z, min - 10)) continue
      banks.push({ x, y: groundFn(x, z) + within(lift), z, halfWidth: within(halfWidth), halfHeight: within(halfHeight) })
    }
  }
  scatter(VALLEY_MIST)
  // Round the temple's foot, and the spray where the fall lands
  for (let k = 0; k < 5; k++) {
    const a = TEMPLE_YAW + (k / 5) * Math.PI * 2 + 0.3
    const r = TEMPLE.base + 60
    banks.push({ x: TEMPLE_SITE.x + Math.sin(a) * r, y: TEMPLE_SITE.y + 30, z: TEMPLE_SITE.z + Math.cos(a) * r, halfWidth: 220, halfHeight: 50 })
  }
  // (it faces south-west: these run along its foot, 60 behind its line)
  for (const k of [0, 50, 100]) {
    banks.push({ x: FALLS_SITE.x - 8 + k, y: FALLS_SITE.y + 40 + k / 4, z: FALLS_SITE.z - 92 + k, halfWidth: 120, halfHeight: 70 })
  }
  banks.push(...ravineMist(track, index, groundFn))
  // Last, the trench's: low along its walls where the ride runs low
  scatter(TRENCH_MIST)
  return banks
}

export interface Vec3 {
  x: number
  y: number
  z: number
}

/** A prop stood on the ground: its base, its turn about y and its uniform scale. */
export interface Prop extends Vec3 {
  yaw: number
  scale: number
}

/** The rider's eye at sample `i`: the rails plus their up times `RIDE_EYE`, the eye height at level 8's scalar. */
export function eyeAt({ x, y, z, ups }: ArcTable, i: number): Vec3 {
  return { x: x[i] + (ups?.x[i] ?? 0) * RIDE_EYE, y: y[i] + (ups?.y[i] ?? 1) * RIDE_EYE, z: z[i] + (ups?.z[i] ?? 0) * RIDE_EYE }
}

/** The point `side` right of the rails (left, if negative) and `up` over them at arc distance `s`. */
export function besideRails(track: ArcTable, s: number, side: number, up = 0): Vec3 {
  const f = trackFrameAt(track, s)
  return { x: f.x - f.tz * side, y: f.y + up, z: f.z + f.tx * side }
}

/** A distance off the rails within `lateral`, either side. */
function eitherSide(rng: () => number, { min, max }: { min: number; max: number }): number {
  return (rng() < 0.5 ? 1 : -1) * (min + rng() * (max - min))
}

/** Whether any part of the ride but the stretch within `span` of arc distance `s` passes within `radius` of (x, z). */
function nearOtherStretch(index: TrackIndex, track: ArcTable, x: number, z: number, radius: number, s: number, span: number): boolean {
  return index.near(x, z, radius, (i) => Math.abs(track.s[i] - s) > span)
}

// The undergrowth (#1193): ferns and broadleaf clumps on the trench walls, wet stone breaking up the turf, buttressed
// giants among them.

/** The ferns' and clumps' nearest approach to the centreline: past the towers' footings and the car's swing. */
export const UNDERGROWTH_MIN_DIST = 20

/** The share of the track the jungle closes in on (#2771): further up the lift, or on higher ground than each `maxY`, its plants hide toucans. */
const OPENING = 0.052
export const OPENING_MIN_DIST = 8
const SEEN = 180
export const PATH_CLEAR = 10

/** Broken columns either side of the path (x, z). */
export const PATH_COLUMNS = [[-205, 618], [-205, 642], [-468, 455], [-444, 455]] as const

export interface Undergrowth {
  ferns: ScatterPoint[]
  shrubs: ScatterPoint[]
  rocks: ScatterPoint[]
  giants: ScatterPoint[]
  saplings: ScatterPoint[]
}

/** Seeded, densest by the rails (`bias`), up the steep trench walls. */
export function undergrowth(track: ArcTable, groundFn: HeightFunction): Undergrowth {
  const rng = createRng(8703)
  const opening = track.count * OPENING
  const near = (count: number, minDist: number, maxDist: number, bias: number, maxSlope: number, samples?: number, maxY = 1e4) =>
    scatterNearTrack({ count, track, heightFn: groundFn, minDist, maxDist, maxRadius: 4000, maxSlope, bias, rng, samples }).filter(
      (p) => !onTemple(p.x, p.z) && p.y < maxY && !(samples && pathDistance(p.x, p.z) < PATH_CLEAR),
    )
  const ferns = near(1300, UNDERGROWTH_MIN_DIST, 300, 2.2, Math.PI / 2.4)
  const shrubs = near(420, UNDERGROWTH_MIN_DIST + 4, 380, 1.8, Math.PI / 2.6)
  const index = buildTrackIndex(track)
  // The colonnade's stretch has big leaves instead, and past `SEEN` a plant is a speck: their triangles pay for the ruins (#2857) and the grove (#3010).
  const small = (p: ScatterPoint) =>
    index.near(p.x, p.z, SEEN) && !index.near(p.x, p.z, BIG_LEAVES.max, (i) => track.s[i] > COLONNADE.from && track.s[i] < COLONNADE.to)
  return {
    rocks: near(120, 45, 260, 1.5, Math.PI / 2.2),
    giants: near(44, 48, 240, 1.4, Math.PI / 4),
    ferns: ferns.filter(small).concat(near(1000, OPENING_MIN_DIST, 130, 0.9, Math.PI / 2.4, opening, 60)),
    shrubs: shrubs.filter(small).concat(near(120, 26, 110, 1, Math.PI / 2.4, opening, 12)),
    saplings: near(52, 12, 45, 1, Math.PI / 4, opening, 0),
  }
}

/** The undergrowth's giant that hides the rope bridge's east rope in the second after the champion falls (#3348): left out as it is drawn, so the rest stand as they did. */
export const hidesRope = ({ x, z }: Pick<Vec3, 'x' | 'z'>) => Math.hypot(x - 1594, z + 838) < 20

// Vine gates (#1193): two buttress-rooted giants either side of the rails, their vines slung over the rider.

/** Arc metres between gates, and the stretch at each end of the ride kept clear (the station). */
const GATE_SPACING = 200
const GATE_ENDS = 180
/** The giants' trunks off the centreline. */
const GATE_HALF = 34
/** The rails at most this far over the giants' ground: the ride in its trench, not on a lift over the trees. */
const GATE_MAX_RISE = 28
/** No gate on a banked stretch (the up's least y) or a steep one (the rise over `GATE_GRADE_SPAN` either way). */
const GATE_MIN_UP_Y = 0.95
const GATE_GRADE_SPAN = 50
const GATE_MAX_GRADE = 26
/** A vine's lowest point over the rails, and the least distance any vine keeps from the rider's eye. */
export const VINE_LOW = 17
export const VINE_EYE_CLEARANCE = 8
/** Strands hang only this far out from the centreline, swinging past the car rather than over it. */
const STRAND_MIN_LATERAL = 13

export interface VineGate {
  giants: [Prop, Prop]
  /** Each vine's points from one giant to the other. */
  ropes: Vec3[][]
  /** Strands hanging off the vines: top, bottom. */
  strands: [Vec3, Vec3][]
}

export function vineGates(track: ArcTable, groundFn: HeightFunction): VineGate[] {
  const rng = createRng(8704)
  const index = buildTrackIndex(track)
  const gates: VineGate[] = []
  for (let s = GATE_ENDS; s < track.length - GATE_ENDS; s += GATE_SPACING * (0.8 + rng() * 0.4)) {
    const f = trackFrameAt(track, s)
    if ((track.ups ? track.ups.y[f.index] : 1) < GATE_MIN_UP_Y) continue
    const ahead = trackFrameAt(track, Math.min(track.length, s + GATE_GRADE_SPAN)).y
    const behind = trackFrameAt(track, Math.max(0, s - GATE_GRADE_SPAN)).y
    if (Math.abs(ahead - f.y) > GATE_MAX_GRADE || Math.abs(behind - f.y) > GATE_MAX_GRADE) continue
    const sides = [1, -1].map((k) => {
      const { x, z } = besideRails(track, s, GATE_HALF * k)
      return { x, z, ground: groundFn(x, z) }
    })
    if (sides.some((p) => f.y - p.ground > GATE_MAX_RISE || onTemple(p.x, p.z) || nearOtherStretch(index, track, p.x, p.z, GATE_HALF - 6, s, 120))) continue

    const anchorY = f.y + 30 + rng() * 8
    const giants = sides.map((p) => ({
      x: p.x,
      y: p.ground - 2,
      z: p.z,
      yaw: rng() * Math.PI * 2,
      scale: Math.max(58, anchorY + 22 - p.ground) + rng() * 14,
    })) as [Prop, Prop]
    const ropes: Vec3[][] = []
    const strands: [Vec3, Vec3][] = []
    const reach = GATE_HALF - 3
    for (const along of [-5, 4]) {
      const low = f.y + VINE_LOW + rng() * 4
      const ends = [anchorY + rng() * 4, anchorY + rng() * 4]
      const mid = (ends[0] + ends[1]) / 2
      const rope: Vec3[] = []
      for (let k = 0; k <= 12; k++) {
        const u = (k / 12) * 2 - 1
        const lateral = u * reach
        // A parabola through both ends, `low` at the middle
        const y = mid + ((ends[1] - ends[0]) / 2) * u - (mid - low) * (1 - u * u)
        const point = { ...besideRails(track, s + along, -lateral), y }
        rope.push(point)
        if (Math.abs(lateral) >= STRAND_MIN_LATERAL && k % 2 === 1) {
          const bottom = Math.max(f.y + RIDE_EYE + VINE_EYE_CLEARANCE, y - 8 - rng() * 16)
          strands.push([point, { ...point, y: bottom }])
        }
      }
      ropes.push(rope)
    }
    gates.push({ giants, ropes, strands })
  }
  return gates
}

/** The grove at the foot of the helix (34.1 to 34.9 s, #3010), by arc distance; taller than `top`, a world height, it stands in the finale's rails and the Guardian's clearing. */
export const GROVE = { from: 6760, to: 6970, spacing: 70, half: 38, top: 172 } as const
/** How far a giant's crown tops its trunk's height (`giantGeometry`). */
const GIANT_TOP = 1.07

export function grove(track: ArcTable, groundFn: HeightFunction): Prop[] {
  const rng = createRng(3010)
  const giants: Prop[] = []
  for (let s: number = GROVE.from; s <= GROVE.to; s += GROVE.spacing) {
    for (const side of [-1, 1]) {
      const { x, z } = besideRails(track, s, side * GROVE.half)
      const y = groundFn(x, z) - 2
      giants.push({ x, y, z, yaw: rng() * Math.PI * 2, scale: (GROVE.top - rng() * 6 - y) / GIANT_TOP })
    }
  }
  return giants
}

// Half-buried statue heads watching the rails (#1193).

const HEAD_LATERAL = { min: 55, max: 120 }
const HEADS = 10

/** Facing the rails (+z), standing on the ground (the model sinks itself); the first, the greatest, faces the station from outside the first bend (#2771). */
export function headsByTheRide(track: ArcTable, groundFn: HeightFunction): Prop[] {
  const rng = createRng(8705)
  const index = buildTrackIndex(track)
  const heads: Prop[] = [{ x: -480, y: groundFn(-480, 654), z: 654, yaw: Math.PI / 2, scale: 44 }]
  for (let tries = 0; heads.length < HEADS && tries < HEADS * 60; tries++) {
    const s = GATE_ENDS + rng() * (track.length - 2 * GATE_ENDS)
    const { x, z } = besideRails(track, s, eitherSide(rng, HEAD_LATERAL))
    if (index.near(x, z, HEAD_LATERAL.min - 10) || onTemple(x, z)) continue
    if (heads.some((p) => Math.hypot(p.x - x, p.z - z) < 280)) continue
    const rails = besideRails(track, s, 0)
    heads.push({ x, y: groundFn(x, z), z, yaw: Math.atan2(rails.x - x, rails.z - z), scale: 18 + rng() * 10 })
  }
  return heads
}

/**
 * Arc distances of the ruined colonnade the ride runs through out of the helix (36 to 41 s, #2857): a column by the rails and one
 * further out on each side every `spacing`, its broken top within `top` of the rails' height.
 */
export const COLONNADE = { from: 7200, to: 8440, spacing: 84, rows: [38, 88], jitter: 16, top: [-6, 34], girth: { min: 7, max: 12 }, clear: 26 } as const

/** As tall as its drop from the rails asks: over the valley it stands on its floor, broken off up at the car. */
export function colonnade(track: ArcTable, groundFn: HeightFunction): (Prop & { height: number })[] {
  const rng = createRng(8709)
  const index = buildTrackIndex(track)
  const columns: (Prop & { height: number })[] = []
  for (let s = COLONNADE.from; s < COLONNADE.to; s += COLONNADE.spacing) {
    for (const row of COLONNADE.rows) {
      for (const side of [-1, 1]) {
        const { x, y, z } = besideRails(track, s + rng() * COLONNADE.jitter, side * (row + rng() * COLONNADE.jitter))
        const ground = Math.min(...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dz]) => groundFn(x + dx * COLONNADE.girth.max, z + dz * COLONNADE.girth.max)))
        const scale = COLONNADE.girth.min + rng() * (COLONNADE.girth.max - COLONNADE.girth.min)
        const height = Math.max(scale, (y + COLONNADE.top[0] + rng() * (COLONNADE.top[1] - COLONNADE.top[0]) - ground) / 4)
        const yaw = rng() * Math.PI * 2
        if (!index.near(x, z, COLONNADE.clear) && !(row === COLONNADE.rows[0] && inCloister(s, 30))) columns.push({ x, y: ground - 2, z, yaw, scale, height })
      }
    }
  }
  return columns
}

/**
 * Big leaves over the bare slopes the colonnade stands on, instead of the small undergrowth (`undergrowth`), in plants this far apart along the
 * rails on each side, this big; none on the valley floor, further `below` the rails than this. */
export const BIG_LEAVES = { step: 5, min: 27, max: 150, below: 82, scale: { min: 18, max: 32 } } as const

export function bigLeaves(track: ArcTable, groundFn: HeightFunction): Prop[] {
  const rng = createRng(8710)
  const index = buildTrackIndex(track)
  const plants: Prop[] = []
  for (let s: number = COLONNADE.from; s < COLONNADE.to; s += BIG_LEAVES.step) {
    for (const side of [-1, 1]) {
      const off = BIG_LEAVES.min + rng() * (BIG_LEAVES.max - BIG_LEAVES.min)
      const { x, y, z } = besideRails(track, s, side * off)
      const ground = groundFn(x, z)
      const size = BIG_LEAVES.scale.min + rng() * (BIG_LEAVES.scale.max - BIG_LEAVES.scale.min)
      const yaw = rng() * Math.PI * 2
      if (ground > y - BIG_LEAVES.below && !index.near(x, z, BIG_LEAVES.min - 1) && !(off < CLOISTER.leaves && inCloister(s, 30))) plants.push({ x, y: ground, z, yaw, scale: size })
    }
  }
  return plants
}

// God rays (#1193): shafts of sun down into the clearings beside the ride.

export interface Shaft extends Vec3 {
  height: number
  width: number
}

export const SHAFT_LATERAL = { min: 70, max: 240 }
/** How many, their distance off the rails, and their height and width: at least, and up to so much more. */
export interface ShaftScatter {
  count: number
  lateral: { min: number; max: number }
  height: readonly [number, number]
  width: readonly [number, number]
}

const SHAFTS: ShaftScatter = { count: 18, lateral: SHAFT_LATERAL, height: [260, 140], width: [16, 18] }

/** `shafts` spread along the ride from arc `from` to `to`: all of it, or the Bloom's nave (`bloom.ts`). */
export function godRays(
  track: ArcTable, groundFn: HeightFunction, { count, lateral, height, width }: ShaftScatter = SHAFTS, from = 0, to = track.length,
): Shaft[] {
  const rng = createRng(8706)
  const index = buildTrackIndex(track)
  const out: Shaft[] = []
  for (let tries = 0; out.length < count && tries < count * 40; tries++) {
    const { x, z } = besideRails(track, from + ((out.length + rng()) / count) * (to - from), eitherSide(rng, lateral))
    if (index.near(x, z, lateral.min - 10)) continue
    out.push({ x, y: groundFn(x, z), z, height: height[0] + rng() * height[1], width: width[0] + rng() * width[1] })
  }
  return out
}

// The Night Ride's fireflies (#1296): drifting either side of the rails at about the rider's eye, all along the ride.

/** How many, their distance off the rails, and their band round the rider's eye (under it to over it). */
export const FIREFLIES = { count: 900, min: 16, max: 170, under: 18, over: 40 } as const
export type FlyScatter = Record<keyof typeof FIREFLIES, number>

export interface Firefly extends Vec3 {
  /** 0..1: where in its drift and blink this one starts. */
  phase: number
}

/**
 * Fireflies over the ground near the ride, none over the rails or in the temple. Where the ground beside the rails stands
 * over the eye (a trench wall, a cut), a fly sits just over it, or is left out once that is more than `over` above the eye.
 * They keep to the ride from arc `from` to `to`: all of it, or the Bloom's nave (`bloom.ts`).
 * Each fly is placed by a random spot on it, so any prefix of the list (`fireflyCount`) still spreads along the whole stretch.
 */
export function fireflies(track: ArcTable, groundFn: HeightFunction, { count, min, max, under, over }: FlyScatter = FIREFLIES, from = 0, to = track.length): Firefly[] {
  const rng = createRng(12960)
  const index = buildTrackIndex(track)
  const flies: Firefly[] = []
  for (let tries = 0; flies.length < count && tries < count * 10; tries++) {
    const eye = eyeAt(track, trackFrameAt(track, from + rng() * (to - from)).index)
    const a = rng() * Math.PI * 2
    const d = min + rng() * (max - min)
    const x = eye.x + Math.cos(a) * d
    const z = eye.z + Math.sin(a) * d
    const y = Math.max(eye.y - under + rng() * (under + over), groundFn(x, z) + 4)
    const phase = rng()
    if (y > eye.y + over || onTemple(x, z) || index.near(x, z, min)) continue
    flies.push({ x, y, z, phase })
  }
  return flies
}

/** Fireflies to draw, a prefix of `fireflies()`: the share of the ambient particle fields (half on touch, thinned by quality). */
export function fireflyCount(total: number, coarsePointer: boolean, particleScale: number): number {
  return Math.round(total * particleShare(coarsePointer, particleScale))
}
