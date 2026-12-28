import { CatmullRomCurve3, Matrix4, Vector3 } from 'three'
import { type HeightFunction, TERRAIN_MESH_SEGMENTS, getTerrainMeshSize } from '@/utils/terrainNoise'
import type { ArcTable } from '@/track/arcLength'
import { createRng } from '@/utils/rng'
import { LANES } from './fairground'
import { BATTERY, STRIKER } from './ringTheBell'
import { type TrackFrame, type TrackIndex, buildTrackIndex, trackFrameAt } from '../../shared/trackClearance'
import {
  ARCH_BOARD_DEPTH,
  ARCH_BOARD_HEIGHT,
  ARCH_BOARD_WIDTH,
  ARCH_HALF_SPAN,
  type Arch,
  FLAG_DROP,
  FLAG_SPACING,
  PALETTE,
  PATH_HALF_WIDTH,
  type PathRow,
  type Placement,
  CHILD_SCALE,
  QUEUE_RAIL,
  type Pole,
  PATH_RIDES,
  RIDES,
  SIGN_HEIGHT,
  SIGN_WIDTH,
  SIGN_Y,
  SIGN_Z,
  STALL_DEPTH,
  STALL_WIDTH,
  type Stall,
  type ThemeParkLayout,
  type Visitor,
  type Wire,
  wirePoint,
} from './parkSpec'

// Everything the Theme Park places, as pure data so layout.test.ts can check it
// against the real level 1 track (rails, towers and the rider's camera).

const STALL_VARIANTS = 3
const LIGHT_POLE_HEIGHT = 30
/** Arch board bottom above the track. */
const ARCH_CLEAR = 30
const ARCH_APPROACH = 250
/** Level 1 eye height (6) + 8. */
const RIDER_CLEARANCE = 14
/** XZ gap between a span across the track and any other pass, whose towers reach the ground. */
const SPAN_TRACK_CLEAR = 14
const SIGN_VARIANT = 2

const STALL_SPACING = 80
const STALL_LATERAL: [number, number] = [50, 108]
/** Stall half-diagonal + tower half-width + margin. */
const STALL_TRACK_CLEAR = 40
const STALL_GAP = 36
const STALL_MAX_STEP = 6
const POLE_TRACK_CLEAR = 14
const WIRE_TRACK_CLEAR = 12
const BULB_SPACING = 6
const MAX_STRING = 170
const BUNTING_COUNT = 10
const BUNTING_HALF_SPAN = 30
const BUNTING_RISE = 32
const BUNTING_SAG = 4
const BUNTING_APPROACH = 80
const PATH_STEP = 8
const PATH_LIFT = 2.5
const TERRAIN_HALF_CELL = (getTerrainMeshSize('themePark') / TERRAIN_MESH_SEGMENTS) * 0.6
/** `safeHeight`'s neighbourhood of a point, for `groundRange`: a path row stands on the highest ground in it. */
const AROUND = [-TERRAIN_HALF_CELL, 0, TERRAIN_HALF_CELL]
/** The promenades' centre lines either side of the rails, between them and the stalls (`STALL_LATERAL`). */
const WALK_LATERAL = 27
/** Only where the rider is this close over the ground: the midway's level, not the lift or a camelback's crest. */
const WALK_MAX_RISE = 24
/** No other pass of the track within this of a promenade's centre (its own rails are WALK_LATERAL away). */
const WALK_TRACK_CLEAR = WALK_LATERAL - PATH_HALF_WIDTH - 3
const WALK_MIN_ROWS = 6
/** Most the ground may fall away under a promenade's slab before the row closes: more and it floats. */
const WALK_MAX_STEP = 2
/** Visitors and flower beds keep this far from a light or bunting pole's centre. */
const POLE_CLEAR = 3
const VISITOR_SCALE = 1.5
/** Visitors this near the track watch it, from the queue out to the promenades' far edge. */
const WATCH_WITHIN = 36
/** They look this far back along the track, so the rider coming up to them sees their faces. */
const WATCH_BACK = 25
/** `buildRailFolk`'s figures, and the child among them. */
const RAIL_FIGURES = 3
const CHILD = 2
/** Share of promenade rows with a group of visitors on them. */
const WALK_CROWD = 0.5
const FLOWER_BED_SCALE = 1.2
const FLOWER_BED_EVERY = 3
const FLOWER_COLORS = 4
/** A promenade bench's centre off its walk's centre line: just past the slab's edge. */
const BENCH_OFF = PATH_HALF_WIDTH + 2
/** Half a bench with its lamp post: no pole within this of its centre. */
const BENCH_CLEAR = 7
const SHIRT_COLORS = 8
const SKIN_TONES = 4
/** Seeded so the park looks the same every ride. */
const SEED = 1
/** The hillsides the ride passes from 19 to 35 s, in track units, and the lots laid out on them: rows either side, a lot's half size. */
const SLOPES_FROM = 2230
const SLOPES_TO = 4420
const SLOPE_NEAR = 24
const SLOPE_ROW = 40
const SLOPE_FAR = 90
const SLOPE_LOT = 18
/** Half a garden, the bigger lot, as drawn in Decorations.tsx, and how far the ground may leave a lot's plane: under a blanket's lift. */
const LOT_HALF_X = 17
const LOT_HALF_Z = 10
const LOT_BEND = 1.2
/** A lot keeps this far out from rails less than SLOPE_UNDER above it, and may lie under higher ones. */
const SLOPE_CLEAR = 36
const SLOPE_UNDER = 30
/** Where a lot is checked against the ground, in half sizes from its middle. */
const LOT_SAMPLES = [-1, -0.5, 0, 0.5, 1]
/** The circus big tops beside the second half (#2466): past the bend at 30 s, and beside the second lift at 37 s, 40 clear of the rails so no canvas fills the view; the doors face the rider coming up, a poster the car beside them. */
export const BIG_TOPS = [
  { x: -725, z: 595, color: 0, scale: 3.3, yaw: 3.05 },
  { x: -100, z: 690, color: 4, scale: 4, yaw: 3.9 },
]
/** The station queue (#1206): switchback lanes on the ground either side of the station straight, from just
 * behind the platform's front to past where the rider sits at 10 s, so the first seconds look down on it. */
const QUEUE_FROM = -30
const QUEUE_TO = 130
const QUEUE_LANES = [8.5, 12]
/** Lateral offsets of the rails either side of the lanes. */
const QUEUE_RAILS = [6.75, 10.25, 13.75]
const QUEUE_SPACING = 3.2
const QUEUE_FILL = 0.55

interface Circle {
  x: number
  z: number
  r: number
}

function hitsAny(circles: Circle[], x: number, z: number, r: number): boolean {
  for (const c of circles) {
    const rr = c.r + r
    if ((c.x - x) ** 2 + (c.z - z) ** 2 < rr * rr) return true
  }
  return false
}

/** The ground point `lateral` off the track at `f`. */
const beside = (f: TrackFrame, lateral: number) => ({ x: f.x - f.tz * lateral, z: f.z + f.tx * lateral })

/** The track runs straight up or down at `f`: no side of it to plan on. */
const headless = (f: TrackFrame) => f.tx === 0 && f.tz === 0

/** The lowest and highest ground under a rectangle turned to `yaw`, at each `across` and `along` of its centre. */
function groundRange(groundFn: HeightFunction, x: number, z: number, yaw: number, across: number[], along: number[]) {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const heights = across.flatMap((lx) => along.map((lz) => groundFn(x + lx * c + lz * s, z - lx * s + lz * c)))
  return { lo: Math.min(...heights), hi: Math.max(...heights) }
}

function wireClear(index: TrackIndex, w: Wire, clear: number): boolean {
  const len = Math.hypot(w.b[0] - w.a[0], w.b[2] - w.a[2])
  const n = Math.max(2, Math.ceil(len / 6))
  for (let k = 0; k <= n; k++) {
    const [x, , z] = wirePoint(w, k / n)
    if (index.near(x, z, clear)) return false
  }
  return true
}

/** So a span is seen ahead and ridden under, not dived through from above. */
function riderStaysBelow(table: ArcTable, d: number, approach: number, y: number): boolean {
  for (let a = d - approach; a <= d + 60; a += 10) {
    if (trackFrameAt(table, a).y + RIDER_CLEARANCE > y) return false
  }
  return true
}

/** End points of a span across the track at `f`, if no other pass comes near it. */
function spanAcross(index: TrackIndex, f: TrackFrame, halfSpan: number, occupied: Circle[]) {
  const sLocal = index.table.s[f.index]
  const elsewhere = (i: number) => Math.abs(index.table.s[i] - sLocal) > 2 * halfSpan + 30
  for (let k = -1; k <= 1.001; k += 0.1) {
    const { x, z } = beside(f, halfSpan * k)
    if (index.near(x, z, SPAN_TRACK_CLEAR, elsewhere)) return null
  }
  const ends = [-halfSpan, halfSpan].map((lateral) => beside(f, lateral))
  return ends.some((p) => hitsAny(occupied, p.x, p.z, 6)) ? null : ends
}

function planArch(index: TrackIndex, groundFn: HeightFunction, occupied: Circle[]): Arch | null {
  const { table } = index
  // The first low stretch after the opening drop.
  for (let d = 500; d < 4000; d += 20) {
    const f = trackFrameAt(table, d)
    if (f.y > 70 || headless(f)) continue
    const boardY = f.y + ARCH_CLEAR
    if (!riderStaysBelow(table, d, ARCH_APPROACH, boardY)) continue
    const feet = spanAcross(index, f, ARCH_HALF_SPAN, occupied)
    if (!feet) continue
    const top = boardY + ARCH_BOARD_HEIGHT
    const groundY = Math.min(...feet.map((p) => groundFn(p.x, p.z)))
    for (const p of feet) occupied.push({ x: p.x, z: p.z, r: 8 })
    return {
      x: f.x,
      y: f.y,
      z: f.z,
      yaw: Math.atan2(f.tx, f.tz),
      feet,
      boardY,
      groundY,
      postHeight: top - groundY + 2,
    }
  }
  return null
}

/** Closed Catmull-Rom loop through the big rides. */
function planPath(index: TrackIndex, heightFn: HeightFunction): PathRow[] {
  const nodes = [...PATH_RIDES].sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x))
  const n = nodes.length
  const loop = new CatmullRomCurve3(nodes.map((p) => new Vector3(p.x, 0, p.z)), true, 'catmullrom')
  const rows: PathRow[] = []
  const { table } = index
  nodes.forEach((p, k) => {
    const next = nodes[(k + 1) % n]
    const steps = Math.ceil(Math.hypot(next.x - p.x, next.z - p.z) / PATH_STEP)
    for (let j = 0; j < steps; j++) {
      const t = (k + j / steps) / n
      const { x, z } = loop.getPoint(t)
      const along = loop.getTangent(t)
      const y = groundRange(heightFn, x, z, 0, AROUND, AROUND).hi + PATH_LIFT
      rows.push({
        x,
        y,
        z,
        nx: -along.z,
        nz: along.x,
        open: !index.near(x, z, 50, (i) => table.y[i] < y + 30),
      })
    }
  })
  return rows
}

function planStalls(
  index: TrackIndex,
  groundFn: HeightFunction,
  occupied: Circle[],
  path: PathRow[],
  rand: () => number,
): Stall[][] {
  const { table } = index
  const sides: Stall[][] = [[], []]
  const placed: Circle[] = []
  const hw = STALL_WIDTH / 2
  const hd = STALL_DEPTH / 2
  for (let d = STALL_SPACING / 2; d < table.length; d += STALL_SPACING) {
    const f = trackFrameAt(table, d)
    if (headless(f)) continue
    for (let side = 0; side < 2; side++) {
      const sign = side === 0 ? 1 : -1
      const lateral = STALL_LATERAL[0] + rand() * (STALL_LATERAL[1] - STALL_LATERAL[0])
      const { x, z } = beside(f, lateral * sign)
      const variant = Math.floor(rand() * STALL_VARIANTS)
      const color = Math.floor(rand() * PALETTE.length)
      if (index.near(x, z, STALL_TRACK_CLEAR)) continue
      if (hitsAny(occupied, x, z, 18) || hitsAny(placed, x, z, STALL_GAP)) continue
      if (path.some((r) => (r.x - x) ** 2 + (r.z - z) ** 2 < 22 * 22)) continue
      // Face the track; reject slopes the skirt can't hide.
      const yaw = Math.atan2(f.x - x, f.z - z)
      const { lo, hi } = groundRange(groundFn, x, z, yaw, [-hw, hw], [-hd, hd])
      if (hi - lo > STALL_MAX_STEP) continue
      placed.push({ x, z, r: 0 })
      sides[side].push({ x, y: (lo + hi) / 2, z, yaw, variant, color })
    }
  }
  return sides
}

/** A pole in front of each stall, wired to the next stall's pole on the same side. */
function planLights(index: TrackIndex, groundFn: HeightFunction, sides: Stall[][]) {
  const lightPoles: Pole[] = []
  const lightWires: Wire[] = []
  for (const row of sides) {
    let prev: Pole | null = null
    for (const st of row) {
      const off = STALL_DEPTH / 2 + 7
      const x = st.x + Math.sin(st.yaw) * off
      const z = st.z + Math.cos(st.yaw) * off
      if (index.near(x, z, POLE_TRACK_CLEAR)) {
        prev = null
        continue
      }
      const pole = { x, y: groundFn(x, z) - 1, z, height: LIGHT_POLE_HEIGHT + 1 }
      lightPoles.push(pole)
      if (prev) {
        const span = Math.hypot(pole.x - prev.x, pole.z - prev.z)
        const w: Wire = {
          a: [prev.x, prev.y + prev.height, prev.z],
          b: [pole.x, pole.y + pole.height, pole.z],
          sag: Math.min(9, span * 0.07),
        }
        if (span < MAX_STRING && wireClear(index, w, WIRE_TRACK_CLEAR)) lightWires.push(w)
      }
      prev = pole
    }
  }
  return { lightPoles, lightWires }
}

function pushLocal(out: number[], p: Placement, lx: number, ly: number, lz: number) {
  const c = Math.cos(p.yaw)
  const s = Math.sin(p.yaw)
  out.push(p.x + lx * c + lz * s, p.y + ly, p.z - lx * s + lz * c)
}

/** Bulbs along a board's top and bottom edges, on each face in `faceZ`. */
function marquee(out: number[], p: Placement, width: number, bottom: number, height: number, faceZ: number[], step: number) {
  const n = Math.round(width / step)
  for (const z of faceZ) {
    for (let k = 0; k <= n; k++) {
      const x = -width / 2 + (width * k) / n
      pushLocal(out, p, x, bottom, z)
      pushLocal(out, p, x, bottom + height, z)
    }
  }
}

/** Every marquee and festoon bulb: the sign stalls' marquees, the arch's and the light wires'. */
export function bulbsAlong(wires: Wire[], stalls: Stall[], arch: Arch | null): number[] {
  const out: number[] = []
  for (const st of stalls) {
    if (st.variant !== SIGN_VARIANT) continue
    marquee(out, st, SIGN_WIDTH, SIGN_Y - SIGN_HEIGHT / 2, SIGN_HEIGHT, [SIGN_Z + 0.9], 2.75)
  }
  if (arch) {
    const archBase = { ...arch, y: arch.boardY }
    const face = ARCH_BOARD_DEPTH / 2 + 0.9
    marquee(out, archBase, ARCH_BOARD_WIDTH, 0, ARCH_BOARD_HEIGHT, [face, -face], 3.5)
  }
  for (const w of wires) {
    const len = Math.hypot(w.b[0] - w.a[0], w.b[2] - w.a[2])
    const n = Math.max(2, Math.round(len / BULB_SPACING))
    for (let k = 1; k < n; k++) out.push(...wirePoint(w, k / n))
  }
  return out
}

/** Ropes of pennants strung across the track, high enough to ride under. */
function planBunting(index: TrackIndex, groundFn: HeightFunction, occupied: Circle[]) {
  const { table } = index
  const buntingPoles: Pole[] = []
  const buntingWires: Wire[] = []
  const flags: Placement[] = []
  const step = table.length / BUNTING_COUNT
  for (let k = 0; k < BUNTING_COUNT; k++) {
    // Search outwards from the evenly spaced spot: -40, +40, -80, ...
    for (let tries = 0; tries < 20; tries++) {
      const d = step * (k + 0.5) + (tries % 2 ? 1 : -1) * Math.ceil(tries / 2) * 40
      const f = trackFrameAt(table, d)
      if (headless(f) || f.y > 130) continue
      const ropeY = f.y + BUNTING_RISE
      if (!riderStaysBelow(table, d, BUNTING_APPROACH, ropeY - BUNTING_SAG - FLAG_DROP)) continue
      const ends = spanAcross(index, f, BUNTING_HALF_SPAN, occupied)
      if (!ends) continue
      const ground = ends.map((p) => groundFn(p.x, p.z) - 1)
      ends.forEach((p, i) => buntingPoles.push({ x: p.x, y: ground[i], z: p.z, height: ropeY - ground[i] }))
      const w: Wire = { a: [ends[0].x, ropeY, ends[0].z], b: [ends[1].x, ropeY, ends[1].z], sag: BUNTING_SAG }
      buntingWires.push(w)
      const yaw = Math.atan2(f.tx, f.tz)
      const n = Math.round((BUNTING_HALF_SPAN * 2) / FLAG_SPACING)
      for (let j = 1; j < n; j++) {
        const [x, y, z] = wirePoint(w, j / n)
        flags.push({ x, y, z, yaw })
      }
      break
    }
  }
  return { buntingPoles, buntingWires, flags }
}

/** Promenades along both sides of the low track (#1192): what the rider looks down on from the first seconds. */
function planWalks(index: TrackIndex, groundFn: HeightFunction, occupied: Circle[]): PathRow[][] {
  const { table } = index
  const walks: PathRow[][] = []
  for (const sign of [1, -1]) {
    const rows: PathRow[] = []
    for (let d = 0; d < table.length; d += PATH_STEP) {
      const f = trackFrameAt(table, d)
      if (headless(f)) continue
      const { x, z } = beside(f, WALK_LATERAL * sign)
      const nx = -f.tz
      const nz = f.tx
      // The slab spans PATH_HALF_WIDTH across and half a step along: it rests on the highest
      // ground under it, so a row on a slope or the track's own bank would float; close those.
      const { lo, hi } = groundRange(groundFn, x, z, Math.atan2(f.tx, f.tz), [-PATH_HALF_WIDTH, 0, PATH_HALF_WIDTH], [-PATH_STEP / 2, 0, PATH_STEP / 2])
      const open =
        hi - lo <= WALK_MAX_STEP &&
        f.y - groundFn(f.x, f.z) < WALK_MAX_RISE &&
        !index.near(x, z, WALK_TRACK_CLEAR) &&
        !hitsAny(occupied, x, z, PATH_HALF_WIDTH)
      rows.push({ x, y: hi + PATH_LIFT, z, nx, nz, open })
    }
    // A stub of a few rows reads as a stray tile, not a walk.
    for (let i = 0; i < rows.length; ) {
      let j = i
      while (j < rows.length && rows[j].open === rows[i].open) j++
      if (rows[i].open && j - i < WALK_MIN_ROWS) for (let k = i; k < j; k++) rows[k].open = false
      i = j
    }
    walks.push(rows)
  }
  return walks
}

function visitorMaker(rand: () => number) {
  return (x: number, y: number, z: number, yaw: number): Visitor => ({
    x,
    y,
    z,
    yaw,
    scale: VISITOR_SCALE,
    shirt: Math.floor(rand() * SHIRT_COLORS),
    skin: Math.floor(rand() * SKIN_TONES),
  })
}

/** Visitors by the rails turn to the ride, to where the car comes from, and are drawn as people: a figure each, the third a child. */
function watchRide(table: ArcTable, visitors: Visitor[]): Visitor[] {
  // Its own seed: the rest of the park stays where it was.
  const rand = createRng(SEED + 1)
  return visitors.map((v) => {
    let near = 0
    let best = Infinity
    for (let i = 0; i < table.count; i++) {
      const d = Math.hypot(table.x[i] - v.x, table.y[i] - v.y, table.z[i] - v.z)
      if (d < best) [near, best] = [i, d]
    }
    if (best > WATCH_WITHIN) return v
    const seen = trackFrameAt(table, (table.s[near] - WATCH_BACK + table.length) % table.length)
    const figure = Math.floor(rand() * RAIL_FIGURES)
    return {
      ...v,
      yaw: Math.atan2(seen.x - v.x, seen.z - v.z) + (rand() - 0.5) * 0.5,
      scale: figure === CHILD ? VISITOR_SCALE * CHILD_SCALE : VISITOR_SCALE,
      figure,
    }
  })
}

/** Groups strolling the promenades, a queue at each stall, flower beds along both edges of the promenades and
 * benches with a lamp post between them, one edge then the other. */
function planVisitors(
  index: TrackIndex,
  groundFn: HeightFunction,
  walks: PathRow[][],
  stalls: Stall[],
  poles: Circle[],
  rand: () => number,
) {
  const visitors: Visitor[] = []
  const flowerBeds: (Placement & { scale: number; color: number })[] = []
  const benches: Placement[] = []
  const visitor = visitorMaker(rand)
  for (const rows of walks) {
    rows.forEach((r, i) => {
      if (!r.open) return
      if (i % FLOWER_BED_EVERY === 1) {
        // Backs to the grass, facing the walk.
        const s = i % 2 ? 1 : -1
        const x = r.x + r.nx * BENCH_OFF * s
        const z = r.z + r.nz * BENCH_OFF * s
        if (!index.near(x, z, WALK_TRACK_CLEAR - 4) && !hitsAny(poles, x, z, BENCH_CLEAR)) {
          benches.push({ x, y: groundFn(x, z) - 0.3, z, yaw: Math.atan2(r.nx * s, r.nz * s) })
        }
      }
      if (rand() < WALK_CROWD) {
        const group = 1 + Math.floor(rand() * 3)
        const lateral = (rand() * 2 - 1) * (PATH_HALF_WIDTH - 2)
        for (let g = 0; g < group; g++) {
          const x = r.x + r.nx * lateral + (g ? (rand() - 0.5) * 6 : 0)
          const z = r.z + r.nz * lateral + (g ? (rand() - 0.5) * 6 : 0)
          const yaw = rand() * Math.PI * 2
          if (!hitsAny(poles, x, z, POLE_CLEAR)) visitors.push(visitor(x, r.y - 1, z, yaw))
        }
      }
      if (i % FLOWER_BED_EVERY !== 0) return
      const off = PATH_HALF_WIDTH + 3
      // A bed on each edge of the walk, kept off any other pass of the track.
      for (const s of [-1, 1]) {
        const x = r.x + r.nx * off * s
        const z = r.z + r.nz * off * s
        if (index.near(x, z, WALK_TRACK_CLEAR - 4) || hitsAny(poles, x, z, POLE_CLEAR)) continue
        flowerBeds.push({ x, y: groundFn(x, z) - 0.3, z, yaw: Math.atan2(r.nx, r.nz), scale: FLOWER_BED_SCALE, color: Math.floor(rand() * FLOWER_COLORS) })
      }
    })
  }
  for (const st of stalls) {
    const queue = 2 + Math.floor(rand() * 3)
    for (let q = 0; q < queue; q++) {
      const off = STALL_DEPTH / 2 + 3 + q * 3.2
      const across = (rand() - 0.5) * STALL_WIDTH * 0.6
      const x = st.x + Math.sin(st.yaw) * off + Math.cos(st.yaw) * across
      const z = st.z + Math.cos(st.yaw) * off - Math.sin(st.yaw) * across
      if (index.near(x, z, 10) || hitsAny(poles, x, z, POLE_CLEAR)) continue
      visitors.push(visitor(x, groundFn(x, z) - 0.3, z, st.yaw + Math.PI + (rand() - 0.5) * 0.6))
    }
  }
  return { visitors, flowerBeds, benches }
}

/** Rails between the station queue's lanes, every QUEUE_RAIL along, and the riders waiting in them. */
function planQueue(index: TrackIndex, groundFn: HeightFunction, rand: () => number) {
  const { table } = index
  const rails: Placement[] = []
  const visitors: Visitor[] = []
  const visitor = visitorMaker(rand)
  // The ground point `lateral` off the track at d, on the `sign` side, and the track's frame there.
  const spot = (d: number, lateral: number, sign: number) => {
    const f = trackFrameAt(table, (d + table.length) % table.length)
    const { x, z } = beside(f, lateral * sign)
    return { f, x, y: groundFn(x, z), z }
  }
  for (const sign of [1, -1]) {
    for (let d = QUEUE_FROM; d < QUEUE_TO; d += QUEUE_RAIL) {
      for (const lateral of QUEUE_RAILS) {
        const { f, x, y, z } = spot(d + QUEUE_RAIL / 2, lateral, sign)
        rails.push({ x, y, z, yaw: Math.atan2(-f.tz, f.tx) })
      }
    }
    QUEUE_LANES.forEach((lane, k) => {
      for (let d = QUEUE_FROM + 2; d < QUEUE_TO - 2; d += QUEUE_SPACING) {
        if (rand() > QUEUE_FILL) continue
        const { f, x, y, z } = spot(d, lane + (rand() - 0.5) * 1.2, sign)
        // Switchbacks: the inner lane shuffles towards the station, the outer one away from it.
        const dir = k % 2 === 0 ? -1 : 1
        visitors.push(visitor(x, y - 0.3, z, Math.atan2(f.tx * dir, f.tz * dir) + (rand() - 0.5) * 0.5))
      }
    })
  }
  return { rails, visitors }
}

/** Tents and flag poles beyond the midway. */
function planScatter(index: TrackIndex, groundFn: HeightFunction, occupied: Circle[], rand: () => number) {
  const tents: ThemeParkLayout['tents'] = []
  const flagPoles: (Placement & { color: number })[] = []
  const ground = (x: number, z: number) => groundFn(x, z) - 1

  const ring = (count: number, r0: number, r1: number, colorOffset: number) => {
    for (let i = 0; i < count; i++) {
      const theta = ((i + colorOffset * 0.25) / count) * Math.PI * 2
      const r = r0 + rand() * (r1 - r0)
      const x = Math.cos(theta) * r
      const z = Math.sin(theta) * r
      if (index.near(x, z, 45) || hitsAny(occupied, x, z, 28)) continue
      occupied.push({ x, z, r: 26 })
      tents.push({ x, y: ground(x, z), z, yaw: rand() * Math.PI, color: (i + colorOffset) % PALETTE.length })
    }
  }
  ring(14, 1150, 1350, 0)
  ring(10, 1450, 1650, 3)

  for (let i = 0; i < 30; i++) {
    const r = 100 + rand() * 800
    const theta = rand() * Math.PI * 2
    const x = Math.cos(theta) * r
    const z = Math.sin(theta) * r
    const color = Math.floor(rand() * PALETTE.length)
    if (index.near(x, z, 15) || hitsAny(occupied, x, z, 4)) continue
    flagPoles.push({ x, y: ground(x, z), z, yaw: rand() * Math.PI * 2, color })
  }
  // The far fairground the first hill's top looks over (#2412), round the wheel that faces it.
  for (let i = 0; i < 14; i++) {
    const x = 620 + ((i * 7) % 5) * 75
    const z = 60 + i * 28
    tents.push({ x, y: ground(x, z), z, yaw: i, color: i % PALETTE.length })
  }
  for (const t of BIG_TOPS) tents.push({ ...t, y: ground(t.x, t.z) })
  return { tents, flagPoles }
}

/** Gardens and picnics in a row on the hillsides either side of the rails (#2861), clear of the rails, the paths and the props in `occupied` (`layout.test.ts` checks the rest), where the ground is even enough for them (#2883). */
function planSlopes(index: TrackIndex, groundFn: HeightFunction, occupied: Circle[]) {
  const { table } = index
  const gardens: Matrix4[] = []
  const picnics: Matrix4[] = []
  for (const sign of [1, -1]) {
    for (let d = SLOPES_FROM; d < SLOPES_TO; d += SLOPE_ROW) {
      const f = trackFrameAt(table, d)
      // Only the nearest that fits: rows of them were litter from the air (#2907).
      for (let lateral = SLOPE_NEAR; lateral < SLOPE_FAR; lateral += SLOPE_ROW / 2) {
        const { x, z } = beside(f, lateral * sign)
        const y = groundFn(x, z)
        if (index.near(x, z, SLOPE_CLEAR, (i) => table.y[i] < y + SLOPE_UNDER) || hitsAny(occupied, x, z, SLOPE_LOT)) continue
        // Sheared to the slope, its long side along the rails: what stands on it stays upright.
        const rise = (u: number, v: number) => groundFn(x + f.tx * u * LOT_HALF_X - f.tz * v * LOT_HALF_Z, z + f.tz * u * LOT_HALF_X + f.tx * v * LOT_HALF_Z) - y
        const along = (rise(1, 0) - rise(-1, 0)) / 2
        const up = (rise(0, 1) - rise(0, -1)) / 2
        // Where the hill bends away from that plane a hedge would show its end face, or grass come through a blanket (#2883).
        if (LOT_SAMPLES.some((u) => LOT_SAMPLES.some((v) => Math.abs(rise(u, v) - along * u - up * v) > LOT_BEND))) continue
        ;(d % 3 ? gardens : picnics).push(new Matrix4().set(
          f.tx, 0, -f.tz, x,
          along / LOT_HALF_X, 1, up / LOT_HALF_Z, y,
          f.tz, 0, f.tx, z,
          0, 0, 0, 1,
        ))
        occupied.push({ x, z, r: SLOPE_LOT })
        break
      }
    }
  }
  return { gardens, picnics }
}

// Keyed on the table alone: heightFn and groundFn are derived from the same curve
// (SceneManager), so one table always comes with the same terrain.
const cache = new WeakMap<ArcTable, ThemeParkLayout>()

/** Planned once per track and shared by Decorations and Features. */
export function getThemeParkLayout(table: ArcTable, heightFn: HeightFunction, groundFn: HeightFunction): ThemeParkLayout {
  let layout = cache.get(table)
  if (!layout) {
    layout = planThemePark(table, heightFn, groundFn)
    cache.set(table, layout)
  }
  return layout
}

export function planThemePark(
  table: ArcTable,
  heightFn: HeightFunction,
  groundFn: HeightFunction,
): ThemeParkLayout {
  const rand = createRng(SEED)
  const index = buildTrackIndex(table)
  const occupied: Circle[] = RIDES.map((r) => ({ x: r.x, z: r.z, r: r.radius + 15 }))
  // Ring the Bell's striker and battery (#1368) stand on their own ground: nothing is planned over them.
  occupied.push({ ...STRIKER, r: 30 }, { ...BATTERY, r: 30 })
  for (const t of BIG_TOPS) occupied.push({ ...t, r: t.scale * 25 })

  const arch = planArch(index, groundFn, occupied)
  const path = planPath(index, heightFn)
  const stallSides = planStalls(index, groundFn, occupied, path, rand)
  const stalls = stallSides.flat()
  for (const s of stalls) occupied.push({ x: s.x, z: s.z, r: 17 })
  const walks = planWalks(index, groundFn, occupied)
  const lights = planLights(index, groundFn, stallSides)
  for (const p of lights.lightPoles) occupied.push({ x: p.x, z: p.z, r: 2 })
  const bunting = planBunting(index, groundFn, occupied)
  for (const p of bunting.buntingPoles) occupied.push({ x: p.x, z: p.z, r: 2 })
  const poles = [...lights.lightPoles, ...bunting.buntingPoles].map((p) => ({ x: p.x, z: p.z, r: 0 }))
  const scatter = planScatter(index, groundFn, occupied, rand)
  const crowd = planVisitors(index, groundFn, walks, stalls, poles, rand)
  const queue = planQueue(index, groundFn, rand)
  for (const p of [...path, ...walks.flat()]) if (p.open) occupied.push({ x: p.x, z: p.z, r: PATH_HALF_WIDTH })
  const slopes = planSlopes(index, groundFn, occupied)
  // The walks' beds and benches alongside the queue would lie under its outer rail.
  const railed = queue.rails.map((r) => ({ x: r.x, z: r.z, r: QUEUE_RAIL }))

  return {
    arch,
    path,
    stalls,
    ...lights,
    bulbs: bulbsAlong(lights.lightWires, stalls, arch),
    ...bunting,
    ...scatter,
    walks: [...walks, ...LANES],
    visitors: watchRide(table, [...crowd.visitors, ...queue.visitors]),
    flowerBeds: crowd.flowerBeds.filter((b) => !hitsAny(railed, b.x, b.z, 0)),
    benches: crowd.benches.filter((b) => !hitsAny(railed, b.x, b.z, 0)),
    queueRails: queue.rails,
    ...slopes,
  }
}
