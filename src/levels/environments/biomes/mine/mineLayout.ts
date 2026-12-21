import type { ArcTable } from '@/track/arcLength'
import { roostSpec, type RoostSpec } from '@/entities/spawning/roost'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { createRng } from '@/utils/rng'
import { sampleAtOrAfter } from '@/track/setPieces'
import { CART_LOOP, CAVERN, FLOOR_Y, GEODE, GEODE_CENTRE, HEADFRAME, LAKE, LAKE_SURFACE, ORE_STAMP, SIDE_RAIL, SPIRE, geodeRim, hallFloor, lakeDepthShare } from './config'
import { SHELL, roofHeight, shellRadius } from './caveShell'
import { type ShiftLantern, shiftLanterns } from './ghostShift'
import { floorDressing, oreLumps } from './mineFloor'

// Where the Haunted Mine's props stand (#1184), pure, from the ride's arc table; `mineTrack.test.ts` holds them off
// the rails.

type V3 = [number, number, number]

/** A squared timber (or an iron rail) from `a` to `b`, `thick` across. */
export interface Beam {
  a: V3
  b: V3
  thick: number
  /** Iron (a rail, a chain link), or a lump of spilled ore; timber otherwise. */
  iron?: boolean
  ore?: boolean
}

/** One crystal: its foot, how tall and wide it grows, which way (a unit vector) and its colour. */
export interface Crystal {
  at: V3
  dir: V3
  height: number
  radius: number
  violet: boolean
}

/** An ore cart on a side rail: its place and heading. */
export interface Cart {
  x: number
  y: number
  z: number
  yaw: number
}

/** A cobweb in a timber set's corner: the corner, and the web's two edges from it (along the cap, down the post). */
export interface Web {
  at: V3
  along: V3
  down: V3
}

/** A height mirrored about the lake's surface. */
export const mirrorY = (y: number) => 2 * LAKE_SURFACE.y - y

/** A crystal's reflection in the lake: its foot and direction mirrored about the water's surface. */
export function mirrored(c: Crystal): Crystal {
  return { ...c, at: [c.at[0], mirrorY(c.at[1]), c.at[2]], dir: [c.dir[0], -c.dir[1], c.dir[2]] }
}

/** A drip's source and how far it falls to the floor. */
export interface Drip {
  at: V3
  fall: number
}

/** A stalactite hanging from the roof at `at`: `length` down to its tip (moved `lean` in x and z), `radius` at the root, its cone turned by `turn`. */
export interface Stalactite {
  at: V3
  length: number
  radius: number
  lean: [number, number]
  turn: number
}

export interface MineLayout {
  beams: Beam[]
  lanterns: V3[]
  crystals: Crystal[]
  /** Which of `crystals` is the geode's singing crystal (#1413 makes it shootable). */
  singing: number
  carts: Cart[]
  /** The side rail beside the drift (`SIDE_RAIL`, the skeleton miners' race, #1339): its centre line, every `RAIL_STEP` units of the track. */
  sideRail: V3[]
  webs: Web[]
  drips: Drip[]
  /** The pulley blocks at the foot of the headframe's chains. */
  pulleys: V3[]
  /** The azimuth (from the spire) of the geode's notch, towards the ride's straight. */
  geodeFacing: number
  /** The Ghost Shift (#1411): the cavern's cold lanterns on their posts, which catch as its front passes (`ghostShift.ts`). */
  shift: ShiftLantern[]
  stalactites: Stalactite[]
}

/** The timber sets round the track in the shaft and the drift: half their width, their cap over the rails, their spacing. */
export const SET = { half: 26, cap: 34, every: 110, thick: 5 } as const
/** The cobwebs' legs (world units): no deeper into a set's corner than this, well clear of the car. */
const WEB = { min: 7, max: 13 } as const

/** What hangs in the air: the sets' cobwebs and drips. */
interface Air {
  webs: Web[]
  drips: Drip[]
}

/** The trestle's bents under the lift: their spacing and the legs' splay at the foot. */
const BENT = { every: 90, top: 14, foot: 30, thick: 6 } as const
/** The lamp room round the station: the first `length` units of the track, a lit set every `every`, a lantern each side. */
const LAMP_ROOM = { length: 420, every: 70 } as const
/** Track units between the side rail's points; its sleepers lie at every point, a post to the floor at every fourth. */
const RAIL_STEP = 30

/** Is arc sample `i` in the timbered shaft and drift: down the drop (past the headframe) and north along the cave's west side? */
function inDrift(t: ArcTable, i: number): boolean {
  return t.x[i] < HEADFRAME.x + 300 && t.z[i] < HEADFRAME.z + 60
}

/** The arc samples of the timber sets down the shaft and along the drift, `SET.every` apart. */
function driftSets(t: ArcTable): number[] {
  const at: number[] = []
  let next = 0
  for (let i = 0; i < t.count; i++) {
    if (inDrift(t, i) && t.s[i] >= next) {
      at.push(i)
      next = t.s[i] + SET.every
    }
  }
  return at
}

/** Level 10's bat roosts (#1610) hang under the caps of the drift's sets on the floor (not the shaft's), by its posts. */
export const DRIFT_ROOST: RoostSpec = roostSpec({
  sets: (t) => driftSets(t).filter((i) => t.y[i] < FLOOR_Y + 60),
  under: SET.cap - SET.thick / 2,
  side: SET.half - 9,
})

/** The arc distance where the drift opens into the cavern (its last sample): the Ghost Shift's bell (#1411). */
export function shiftBell(t: ArcTable): number {
  let bell = 0
  for (let i = 0; i < t.count; i++) if (inDrift(t, i)) bell = t.s[i]
  return bell
}

/** Is arc sample `i` on the lift up the trestle (the climb north to the headframe)? */
function onLift(t: ArcTable, i: number): boolean {
  return Math.abs(t.x[i] - HEADFRAME.x) < 30 && t.z[i] >= HEADFRAME.z + 60 && t.y[i] > FLOOR_Y + 40
}


/** The track's unit tangent at sample `i`, from its neighbours. */
function tangent(t: ArcTable, i: number): V3 {
  const a = Math.max(0, i - 2)
  const b = Math.min(t.count - 1, i + 2)
  const d: V3 = [t.x[b] - t.x[a], t.y[b] - t.y[a], t.z[b] - t.z[a]]
  const l = Math.hypot(...d) || 1
  return [d[0] / l, d[1] / l, d[2] / l]
}

const add = (p: V3, q: V3, k = 1): V3 => [p[0] + q[0] * k, p[1] + q[1] * k, p[2] + q[2] * k]

/** The track's frame at sample `i`: its tangent, the up square to it and the rider's right. */
function frameAt(t: ArcTable, i: number): { f: V3; up: V3; right: V3 } {
  const f = tangent(t, i)
  const dot = f[1]
  const up0: V3 = [-f[0] * dot, 1 - f[1] * dot, -f[2] * dot]
  const ul = Math.hypot(...up0)
  const up: V3 = [up0[0] / ul, up0[1] / ul, up0[2] / ul]
  return { f, up, right: [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]] }
}

/** A timber set across the track at sample `i`: two posts down to the floor (or the shaft's lining) and a cap; a lantern on its right post, or (`both`) on each. */
function timberSet(t: ArcTable, i: number, beams: Beam[], lanterns: V3[], lit: boolean, both: boolean, rng?: () => number, air?: Air) {
  const p: V3 = [t.x[i], t.y[i], t.z[i]]
  const { up, right } = frameAt(t, i)
  const below = Math.min(40, Math.max(8, p[1] - hallFloor(p[0], p[2])))
  for (const s of [1, -1]) {
    const foot = add(add(p, right, s * SET.half), up, -below)
    beams.push({ a: foot, b: add(add(p, right, s * SET.half), up, SET.cap + SET.thick / 2), thick: SET.thick })
  }
  beams.push({ a: add(add(p, right, -SET.half - 4), up, SET.cap), b: add(add(p, right, SET.half + 4), up, SET.cap), thick: SET.thick })
  if (lit) lanterns.push(add(add(p, right, SET.half - 7), up, SET.cap - 7))
  if (lit && both) lanterns.push(add(add(p, right, 7 - SET.half), up, SET.cap - 7))
  if (rng && air) setAir(p, up, right, rng, air)
}

/** A web in one or both top corners of the set at `p`, and a drip off the cap beside the post. */
function setAir(p: V3, up: V3, right: V3, rng: () => number, air: Air) {
  for (const s of [1, -1]) {
    const corner = add(add(p, right, s * (SET.half - SET.thick / 2)), up, SET.cap - SET.thick / 2)
    if (rng() < 0.55) {
      const size = WEB.min + rng() * (WEB.max - WEB.min)
      air.webs.push({ at: corner, along: add([0, 0, 0], right, -s * size), down: add([0, 0, 0], up, -size * (0.8 + rng() * 0.4)) })
    }
    if (rng() < 0.35) {
      const at = add(add(p, right, s * (SET.half - 3)), up, SET.cap - SET.thick)
      air.drips.push({ at, fall: Math.max(10, at[1] - hallFloor(at[0], at[2])) })
    }
  }
}

/** The side rail's centre line (#1339): a point every `step` units of the track from arc distance `from`, and the flat right at each. */
export interface SideRail {
  from: number
  step: number
  line: V3[]
  side: V3[]
}

/**
 * The side rail beside the drift (#1339): from `SIDE_RAIL.start` units past the drift's first sample on the floor,
 * `SIDE_RAIL.offset` to the car's right at the track's height, `SIDE_RAIL.length` long. Its line is what the rails are
 * laid on (`sideRailBeams`) and what the skeleton miners' carts roll along (`SkeletonMiner.tsx`).
 */
export function sideRailLine(t: ArcTable): SideRail {
  let first = 0
  while (first < t.count && !(inDrift(t, first) && t.y[first] < FLOOR_Y + 30)) first++
  const from = t.s[Math.min(first, t.count - 1)] + SIDE_RAIL.start
  const line: V3[] = []
  const side: V3[] = []
  for (let s = from; s <= from + SIDE_RAIL.length; s += RAIL_STEP) {
    const i = sampleAtOrAfter(t, s)
    const { right } = frameAt(t, i)
    const flat = Math.hypot(right[0], right[2]) || 1
    const r: V3 = [right[0] / flat, 0, right[2] / flat]
    side.push(r)
    line.push(add([t.x[i], t.y[i], t.z[i]], r, SIDE_RAIL.offset))
  }
  return { from, step: RAIL_STEP, line, side }
}

/** The side rail's iron: a pair of rails `SIDE_RAIL.gauge` either side of its line, on sleepers, a post to the floor at every fourth. */
function sideRailBeams({ line, side }: SideRail, beams: Beam[]) {
  for (let k = 0; k < line.length; k++) {
    const c = line[k]
    beams.push({ a: add(add(c, side[k], 11), [0, -1.5, 0]), b: add(add(c, side[k], -11), [0, -1.5, 0]), thick: 2.4 })
    if (k % 4 === 0) beams.push({ a: [c[0], hallFloor(c[0], c[2]), c[2]], b: [c[0], c[1] - 2.5, c[2]], thick: 4 })
    if (k > 0) {
      for (const g of [1, -1]) {
        beams.push({ a: add(line[k - 1], side[k - 1], g * SIDE_RAIL.gauge), b: add(c, side[k], g * SIDE_RAIL.gauge), thick: 1.6, iron: true })
      }
    }
  }
}

/** A trestle bent under the lift at sample `i`: two splayed legs from the floor to the track, braced. */
function trestleBent(t: ArcTable, i: number, beams: Beam[], lanterns: V3[], lit: boolean) {
  const x = t.x[i]
  const z = t.z[i]
  const top = t.y[i] - 8
  const floor = hallFloor(x, z)
  const splay = BENT.foot + (top - floor) * 0.1
  const leg = (s: number, y: number): V3 => [x + s * (BENT.top + (splay - BENT.top) * (1 - (y - floor) / (top - floor))), y, z]
  for (const s of [1, -1]) beams.push({ a: leg(s, floor), b: leg(s, top), thick: BENT.thick })
  // Ledgers every 120 up, and a diagonal brace between each pair
  let prev = floor
  for (let y = floor + 120; y < top - 30; y += 120) {
    beams.push({ a: leg(-1, y), b: leg(1, y), thick: BENT.thick - 2 })
    beams.push({ a: leg(-1, prev), b: leg(1, y), thick: BENT.thick - 2 })
    prev = y
  }
  beams.push({ a: leg(-1, top - 30), b: leg(1, top - 30), thick: BENT.thick })
  if (lit) lanterns.push(leg(1, top - 10))
}

/** The headframe over the lift's crest: two tall posts from the floor astride the rails, braced, the wheel's axle across them. */
function headframe(beams: Beam[], lanterns: V3[]) {
  const { x, y, z } = HEADFRAME
  const floor = hallFloor(x, z)
  for (const s of [1, -1]) {
    beams.push({ a: [x + s * 150, floor, z], b: [x + s * 60, y + 30, z], thick: 12 })
    beams.push({ a: [x + s * 150, floor, z + 140], b: [x + s * 60, y + 30, z], thick: 9 })
  }
  for (const h of [0.45, 0.75]) {
    const yy = floor + (y - floor) * h
    const w = 150 - 90 * h
    beams.push({ a: [x - w, yy, z], b: [x + w, yy, z], thick: 8 })
  }
  beams.push({ a: [x - 70, y, z], b: [x + 70, y, z], thick: 10, iron: true })
  beams.push({ a: [x, y - HEADFRAME.radius, z], b: [x + 40, FLOOR_Y + 40, z], thick: 1.5, iron: true })
  lanterns.push([x + 62, y - 40, z + 12], [x - 62, y - 40, z + 12], [x + 110, floor + (y - floor) * 0.45 + 12, z + 8])
}

/** A chain's links, `CHAIN.link` long with a gap between, hanging straight down from `top` for `length`. */
const CHAIN = { link: 7, gap: 1.6, thick: 2.2 } as const

/** Chains off the headframe's ledgers, outboard of the lift, each down to a pulley block (and a drip off the block). */
function headframeChains(beams: Beam[], pulleys: V3[], drips: Drip[]) {
  const { x, y, z } = HEADFRAME
  const floor = hallFloor(x, z)
  const hangs = [
    { h: 0.75, out: 0.75, length: 150 },
    { h: 0.75, out: -0.9, length: 230 },
    { h: 0.45, out: 0.65, length: 110 },
    { h: 0.45, out: -0.7, length: 190 },
  ]
  for (const { h, out, length } of hangs) {
    const top = floor + (y - floor) * h - 4
    const cx = x + (150 - 90 * h) * out
    for (let d = 0; d + CHAIN.link <= length; d += CHAIN.link + CHAIN.gap) {
      beams.push({ a: [cx, top - d - CHAIN.link, z], b: [cx, top - d, z], thick: CHAIN.thick, iron: true })
    }
    const block: V3 = [cx, top - length - 6, z]
    pulleys.push(block)
    drips.push({ at: [cx, block[1] - 8, z], fall: block[1] - 8 - floor })
  }
}

/** Crystals in a cluster round `at`: a tall one and smaller ones leaning out from it. */
function cluster(rng: () => number, at: V3, up: V3, size: number, out: Crystal[]) {
  const violet = rng() < 0.4
  out.push({ at, dir: up, height: size, radius: size * 0.16, violet })
  const n = 2 + Math.floor(rng() * 4)
  for (let k = 0; k < n; k++) {
    const lean = 0.35 + rng() * 0.5
    const a = rng() * Math.PI * 2
    const d: V3 = [up[0] + Math.cos(a) * lean, up[1], up[2] + Math.sin(a) * lean]
    const l = Math.hypot(...d)
    out.push({ at, dir: [d[0] / l, d[1] / l, d[2] / l], height: size * (0.35 + rng() * 0.45), radius: size * 0.12, violet: rng() < 0.5 ? violet : !violet })
  }
}

/** Which way (azimuth from the spire) the ride comes at the geode: from the straight ~450 before the helix closes in. */
function geodeFacing(t: ArcTable): number {
  let i = 0
  while (i < t.count - 1 && Math.hypot(t.x[i] - SPIRE.x, t.z[i] - SPIRE.z) > 280) i++
  const j = sampleAtOrAfter(t, Math.max(0, t.s[i] - 450))
  return Math.atan2(t.z[j] - SPIRE.z, t.x[j] - SPIRE.x)
}

/** The geode's lining (violet, a few cyan) growing in from its inner wall, and its singing crystal in the notch. */
function geodeCrystals(rng: () => number, facing: number, out: Crystal[]): number {
  const [gx, gy, gz] = GEODE_CENTRE
  const inner = GEODE.radius - GEODE.thick
  for (let tries = 0, placed = 0; placed < 44 && tries < 1000; tries++) {
    const a = rng() * Math.PI * 2
    const dy = -0.1 + rng() * (geodeRim(a, facing) - 0.05 + 0.1)
    const r = Math.sqrt(1 - dy * dy)
    const at: V3 = [gx + Math.cos(a) * r * inner, gy + dy * (GEODE.height - GEODE.thick), gz + Math.sin(a) * r * inner]
    if (at[1] < FLOOR_Y + 2) continue
    const d: V3 = [-Math.cos(a), 0.5 + rng() * 0.5, -Math.sin(a)]
    const l = Math.hypot(...d)
    const size = 16 + rng() * 30
    out.push({ at, dir: [d[0] / l, d[1] / l, d[2] / l], height: size, radius: size * 0.2, violet: rng() < 0.8 })
    placed++
  }
  const r = inner * 0.7
  const lean = 0.12
  out.push({ at: [gx + Math.cos(facing) * r, FLOOR_Y - 4, gz + Math.sin(facing) * r], dir: [Math.cos(facing) * lean, Math.sqrt(1 - lean * lean), Math.sin(facing) * lean], height: 300, radius: 20, violet: false })
  return out.length - 1
}

/** The crystal cavern's clusters: the spire, the floor and lake shore off the rails, and the rock of its walls and roof. */
function crystals(t: ArcTable): Crystal[] {
  const rng = createRng(1184_10)
  const index = buildTrackIndex(t)
  const out: Crystal[] = []
  const foot: V3 = [SPIRE.x, FLOOR_Y, SPIRE.z]
  out.push({ at: foot, dir: [0, 1, 0], height: SPIRE.height, radius: SPIRE.radius, violet: false })
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + rng()
    const lean = 0.3 + rng() * 0.25
    const d: V3 = [Math.cos(a) * lean, 1, Math.sin(a) * lean]
    const l = Math.hypot(...d)
    out.push({ at: [SPIRE.x + Math.cos(a) * 30, FLOOR_Y, SPIRE.z + Math.sin(a) * 30], dir: [d[0] / l, d[1] / l, d[2] / l], height: SPIRE.height * (0.35 + rng() * 0.3), radius: SPIRE.radius * 0.6, violet: k % 2 === 0 })
  }
  for (let tries = 0, placed = 0; placed < 46 && tries < 2000; tries++) {
    const x = CAVERN.minX + rng() * (CAVERN.maxX - CAVERN.minX - 200)
    const z = CAVERN.minZ + 200 + rng() * (CAVERN.maxZ - CAVERN.minZ - 200)
    const size = 50 + rng() * 110
    if (lakeDepthShare(x, z) > -0.04) continue
    if (index.near(x, z, size * 0.6 + 50)) continue
    if (Math.hypot(x - SPIRE.x, z - SPIRE.z) < 300) continue
    if (Math.hypot(x - SHELL.x, z - SHELL.z) > 0.8 * Math.min(SHELL.a, SHELL.c)) continue
    cluster(rng, [x, hallFloor(x, z) - 4, z], [0, 1, 0], size, out)
    placed++
  }
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2 + rng() * 0.2
    const x = LAKE.x + Math.cos(a) * LAKE.rx * 1.04
    const z = LAKE.z + Math.sin(a) * LAKE.rz * 1.04
    if (index.near(x, z, 80)) continue
    cluster(rng, [x, FLOOR_Y - 6, z], [-Math.cos(a) * 0.3, 0.95, -Math.sin(a) * 0.3], 40 + rng() * 50, out)
  }
  // The cavern's walls and roof: clusters on the rock, growing in towards the hall
  for (let tries = 0, placed = 0; placed < 40 && tries < 2000; tries++) {
    const theta = rng() * Math.PI * 2
    const dy = 0.05 + rng() * 0.9
    const r = Math.sqrt(1 - dy * dy)
    const dx = r * Math.cos(theta)
    const dz = r * Math.sin(theta)
    const len = shellRadius(dx, dy, dz) * 0.985
    const x = SHELL.x + dx * len
    const z = SHELL.z + dz * len
    if (x < CAVERN.minX || z > CAVERN.maxZ) continue
    const y = SHELL.y + dy * len
    if (y < FLOOR_Y + 40) continue
    cluster(rng, [x, y, z], [-dx, -dy, -dz], 70 + rng() * 120, out)
    placed++
  }
  return out
}

/** The roof's stalactites (#2129): how many, how long, how far their whole length keeps from the track and the headframe's wheel. */
const STALACTITES = { count: 110, minLength: 50, maxLength: 240, clear: 110, wheel: 260 } as const

/** Stalactites over the hall, rooted in the roof, their tips clear of the track, the wheel and its chains. */
function stalactites(t: ArcTable): Stalactite[] {
  const rng = createRng(2129)
  const out: Stalactite[] = []
  for (let tries = 0; out.length < STALACTITES.count && tries < 1500; tries++) {
    const a = rng() * Math.PI * 2
    const d = Math.sqrt(rng()) * 0.85
    const x = SHELL.x + Math.cos(a) * d * SHELL.a
    const z = SHELL.z + Math.sin(a) * d * SHELL.c
    const y = roofHeight(x, z) + 15
    if (y < FLOOR_Y + 500) continue
    const length = STALACTITES.minLength + rng() ** 2 * (STALACTITES.maxLength - STALACTITES.minLength)
    if (Math.hypot(x - HEADFRAME.x, z - HEADFRAME.z) < STALACTITES.wheel) continue
    let clear = true
    for (let i = 0; i < t.count && clear; i += 4) {
      const dy = Math.max(0, y - length - t.y[i], t.y[i] - y)
      clear = Math.hypot(t.x[i] - x, dy, t.z[i] - z) > STALACTITES.clear + length * 0.3
    }
    if (!clear) continue
    out.push({ at: [x, y, z], length, radius: length * (0.16 + rng() * 0.12), lean: [(rng() - 0.5) * length * 0.2, (rng() - 0.5) * length * 0.2], turn: rng() * Math.PI })
  }
  return out
}

/** Ore carts on short spurs beside the floor-level straights, off the track: two carts on each spur. */
function cartSpurs(t: ArcTable, beams: Beam[], lanterns: V3[]): Cart[] {
  const index = buildTrackIndex(t)
  const carts: Cart[] = []
  const SPUR = { length: 320, offset: 90, gauge: 7 } as const
  for (const share of [0.02, 0.2, 0.24, 0.3, 0.84, 0.9, 0.96]) {
    if (carts.length >= 8) break
    const i = sampleAtOrAfter(t, share * t.length)
    if (t.y[i] > FLOOR_Y + 60) continue
    const f = tangent(t, i)
    const fl = Math.hypot(f[0], f[2]) || 1
    const fx = f[0] / fl
    const fz = f[2] / fl
    for (const side of [1, -1]) {
      const cx = t.x[i] - fz * SPUR.offset * side
      const cz = t.z[i] + fx * SPUR.offset * side
      const ends = [-0.5, 0, 0.5].map((k) => [cx + fx * SPUR.length * k, cz + fz * SPUR.length * k])
      if (ends.some(([x, z]) => index.near(x, z, 45) || lakeDepthShare(x, z) > -0.05)) continue
      const y = FLOOR_Y + 1
      for (const g of [1, -1]) {
        const ox = -fz * SPUR.gauge * g
        const oz = fx * SPUR.gauge * g
        beams.push({ a: [ends[0][0] + ox, y, ends[0][1] + oz], b: [ends[2][0] + ox, y, ends[2][1] + oz], thick: 1.6, iron: true })
      }
      for (let k = -0.5; k <= 0.5; k += 1 / 16) {
        const x = cx + fx * SPUR.length * k
        const z = cz + fz * SPUR.length * k
        beams.push({ a: [x + fz * 11, y - 1.5, z - fx * 11], b: [x - fz * 11, y - 1.5, z + fx * 11], thick: 2.4 })
      }
      const yaw = Math.atan2(fx, fz)
      for (const k of [-0.22, 0.12]) carts.push({ x: cx + fx * SPUR.length * k, y: y + 1, z: cz + fz * SPUR.length * k, yaw })
      const [ex, ez] = ends[2]
      beams.push({ a: [ex - fz * 18, FLOOR_Y, ez + fx * 18], b: [ex - fz * 18, FLOOR_Y + 46, ez + fx * 18], thick: 4 })
      lanterns.push([ex - fz * 18, FLOOR_Y + 40, ez + fx * 18 + 4])
      break
    }
  }
  return carts
}

/** A cold lantern's post: from the floor (or the lake's bed) up to the lantern sat on it. */
function lanternPosts(lanterns: readonly ShiftLantern[], beams: Beam[]) {
  for (const { at: [x, y, z] } of lanterns) beams.push({ a: [x, hallFloor(x, z), z], b: [x, y - 6, z], thick: 4 })
}

/** The cart loop's old track (`CART_LOOP`): two iron rails round the ellipse on timber sleepers. */
function cartLoopTrack(beams: Beam[]) {
  const { x, z, rx, rz } = CART_LOOP
  const n = 36
  const y = FLOOR_Y + 1
  const at = (k: number, g: number): V3 => {
    const a = (k / n) * Math.PI * 2
    return [x + (rx + g) * Math.cos(a), y, z + (rz + g) * Math.sin(a)]
  }
  for (let k = 0; k < n; k++) {
    for (const g of [-7, 7]) beams.push({ a: at(k, g), b: at(k + 1, g), thick: 1.6, iron: true })
    const [ax, , az] = at(k + 0.5, -11)
    const [bx, , bz] = at(k + 0.5, 11)
    beams.push({ a: [ax, y - 1.5, az], b: [bx, y - 1.5, bz], thick: 2.4 })
  }
}

/** The ore stamp's frame (`ORE_STAMP`): a timber mortar box on the floor, two posts and a cam beam across the top. */
function stampFrame(beams: Beam[]) {
  const { x, z, yaw, heads, gap, height } = ORE_STAMP
  const half = (heads / 2) * gap + 6
  const ax = Math.cos(yaw)
  const az = -Math.sin(yaw)
  const p = (k: number, y: number): V3 => [x + ax * k, y, z + az * k]
  beams.push({ a: p(-half, FLOOR_Y + 6), b: p(half, FLOOR_Y + 6), thick: 14 })
  for (const k of [-half, half]) beams.push({ a: p(k, FLOOR_Y), b: p(k, FLOOR_Y + height + 8), thick: 6 })
  beams.push({ a: p(-half, FLOOR_Y + height), b: p(half, FLOOR_Y + height), thick: 7 })
}

export function mineLayout(t: ArcTable): MineLayout {
  const beams: Beam[] = []
  const lanterns: V3[] = []
  const air: Air = { webs: [], drips: [] }
  const pulleys: V3[] = []
  const rng = createRng(1340_1)
  let bents = 0
  let sets = 0
  let nextSet = 0
  let nextBent = 0
  for (let i = 0; i < t.count && t.s[i] < LAMP_ROOM.length; i += 1) {
    if (t.s[i] >= nextSet) {
      timberSet(t, i, beams, lanterns, true, true)
      nextSet = t.s[i] + LAMP_ROOM.every
    }
  }
  for (const i of driftSets(t)) timberSet(t, i, beams, lanterns, sets++ % 2 === 0 || t.y[i] > FLOOR_Y + 60, false, rng, air)
  for (let i = 0; i < t.count; i++) {
    if (onLift(t, i) && t.s[i] >= nextBent) {
      trestleBent(t, i, beams, lanterns, bents++ % 2 === 1)
      nextBent = t.s[i] + BENT.every
    }
  }
  headframe(beams, lanterns)
  headframeChains(beams, pulleys, air.drips)
  const carts = cartSpurs(t, beams, lanterns)
  for (const c of carts) oreLumps(rng, c.x, c.z, 14, 16, 6, beams)
  const shift = shiftLanterns(t, shiftBell(t))
  lanternPosts(shift, beams)
  cartLoopTrack(beams)
  stampFrame(beams)
  const rail = sideRailLine(t)
  sideRailBeams(rail, beams)
  const facing = geodeFacing(t)
  const all = crystals(t)
  const singing = geodeCrystals(rng, facing, all)
  floorDressing(t, beams, all.filter((c) => c.at[1] < FLOOR_Y + 10).map((c) => c.at))
  return { beams, lanterns, crystals: all, singing, geodeFacing: facing, carts, sideRail: rail.line, ...air, pulleys, shift, stalactites: stalactites(t) }
}
