// The one format of generated ride data (`scripts/gen-ride-levels.mjs` writes it, each `<name>Level.ts` reads it back): a
// ride's control points rounded and packed into two strings of whole numbers, so the level registry (startup JS) holds a
// ride without the ride elements that build it. Pure: the generator and the ride data tests share the rounding.
import type { RailPoint } from '@/track/curves/SplineCurve'
import type { WallSurface } from '@/types/level'

/** Decimals kept: a control point's position (0 = whole world units) and its up. */
export interface RidePrecision {
  position: number
  up: number
}

/** A ride's control points packed, a character a whole number (`encode`), column by column: every x, then every y, then every z.
 * `xyz` is the first point, the first step, then each step's change from the step before, in units of 10^-position (a straight is a
 * run of zeros, a steady curve small ones, and they gzip well). `ups` is each rolled point's index step from the last rolled
 * point's, then its up in units of 10^-up: x and z as changes from the last, and what y is off the unit vector's (`upY`). */
export interface PackedPoints {
  position: number
  up: number
  xyz: string
  ups: string
  /** A ride laid out in a frame turned `yaw` about y (level 2's faces the Pyramid, #864) packs in that frame, where its straights run along the axes and their steps repeat. */
  yaw?: number
}

/** The character for 0. Common numbers then sit where JavaScript's own punctuation and digits do, and no quote is ever written. */
const ZERO = 40

/** One character a number: 0, -1, 1, -2, 2… from `ZERO` up (the surrogates aren't characters, so a number that lands there throws). */
export function encode(numbers: readonly number[]): string {
  return numbers.map((v) => {
    const code = ZERO + (v < 0 ? -2 * v - 1 : 2 * v)
    if (!(code < 0xd800 || (code > 0xdfff && code <= 0x10ffff))) throw new Error(`${v} doesn't fit a ride's packed character`)
    return String.fromCodePoint(code)
  }).join('')
}

export function decode(text: string): number[] {
  return Array.from(text, (c) => {
    const n = c.codePointAt(0)! - ZERO
    return n % 2 ? -(n + 1) / 2 : n / 2
  })
}

/** Rows of `width` to one list, column by column. */
const columns = (rows: readonly number[][], width: number) => Array.from({ length: width }, (_, k) => rows.map((row) => row[k])).flat()

/** The whole y of a unit up `length` units long, from its x and z and the side of level the last one was on. */
const upY = (x: number, z: number, length: number, lastY: number) =>
  Math.round(Math.sqrt(Math.max(0, length * length - x * x - z * z))) * (lastY < 0 ? -1 : 1)

type Xyz = { x: number; y: number; z: number }

/** A world point into the frame turned `yaw` about y, and back (`out`). */
function turn<T extends Xyz>(p: T, yaw: number, out: boolean): T {
  const [c, s] = [Math.cos(yaw), out ? Math.sin(yaw) : -Math.sin(yaw)]
  return { ...p, x: p.x * c + p.z * s, z: -p.x * s + p.z * c }
}

function turnPoint(p: RailPoint, yaw: number, out = false): RailPoint {
  if (!yaw) return p
  const q = turn(p, yaw, out)
  if (p.up) q.up = turn(p.up, yaw, out)
  return q
}

/** `v` to `digits` decimals (never -0). */
export function roundTo(v: number, digits: number): number {
  const scale = 10 ** digits
  return Math.round(v * scale) / scale + 0
}

/** Every number in `value` to `digits` significant digits, float dust (`-1.11e-16`) to 0: full doubles cost the startup JS ~2 KB gz
 * a ride. For a ride's settings (zones, beats, tunnels) and anything else it ships beside its control points. */
export function roundNumbers<T>(value: T, digits = 6): T {
  return JSON.parse(
    JSON.stringify(value, (_key, v: unknown) =>
      typeof v === 'number' ? Number((Math.abs(v) < 1e-9 ? 0 : v).toPrecision(digits)) + 0 : v,
    ),
  ) as T
}

/** The control points as the shipped ride has them (rounded in the frame turned `yaw`, as `packPoints` packs them). */
export function roundPoints(points: readonly RailPoint[], precision: RidePrecision, yaw = 0): RailPoint[] {
  return points.map((world) => {
    const p = turnPoint(world, yaw)
    const q: RailPoint = { x: roundTo(p.x, precision.position), y: roundTo(p.y, precision.position), z: roundTo(p.z, precision.position) }
    if (p.up) q.up = { x: roundTo(p.up.x, precision.up), y: roundTo(p.up.y, precision.up), z: roundTo(p.up.z, precision.up) }
    return turnPoint(q, yaw, true)
  })
}

export function packPoints(world: readonly RailPoint[], precision: RidePrecision, yaw = 0): PackedPoints {
  const points = world.map((p) => turnPoint(p, yaw))
  const scale = 10 ** precision.position
  let last = [0, 0, 0]
  let lastStep = [0, 0, 0]
  const steps = points.map((p, i) => {
    const units = [p.x, p.y, p.z].map((v) => Math.round(v * scale))
    const step = units.map((u, k) => u - last[k])
    // The first point whole, the first step whole, then each step's change
    const change = i < 2 ? step : step.map((d, k) => d - lastStep[k])
    last = units
    lastStep = step
    return change
  })
  const upScale = 10 ** precision.up
  const ups: number[][] = []
  let lastRolled = 0
  let [lastX, lastY, lastZ] = [0, 1, 0]
  points.forEach(({ up }, i) => {
    if (!up) return
    const [x, y, z] = [up.x, up.y, up.z].map((v) => Math.round(v * upScale))
    ups.push([i - lastRolled, x - lastX, z - lastZ, y - upY(x, z, upScale, lastY)])
    lastRolled = i
    ;[lastX, lastY, lastZ] = [x, y, z]
  })
  const packed = { position: precision.position, up: precision.up, xyz: encode(columns(steps, 3)), ups: encode(columns(ups, 4)) }
  return yaw ? { ...packed, yaw } : packed
}

export function unpackPoints({ position, up, xyz, ups, yaw = 0 }: PackedPoints): RailPoint[] {
  const scale = 10 ** position
  const upScale = 10 ** up
  const points: RailPoint[] = []
  const steps = decode(xyz)
  const count = steps.length / 3
  let [x, y, z] = [0, 0, 0]
  let [dx, dy, dz] = [0, 0, 0]
  for (let i = 0; i < count; i++) {
    if (i === 1) [dx, dy, dz] = [0, 0, 0] // The first point was whole; from here the steps add up
    dx += steps[i]
    dy += steps[count + i]
    dz += steps[2 * count + i]
    x += dx
    y += dy
    z += dz
    points.push({ x: x / scale + 0, y: y / scale + 0, z: z / scale + 0 })
  }
  const turns = decode(ups)
  const rolls = turns.length / 4
  let rolled = 0
  ;[x, y, z] = [0, 1, 0]
  for (let i = 0; i < rolls; i++) {
    rolled += turns[i]
    x += turns[rolls + i]
    z += turns[2 * rolls + i]
    y = upY(x, z, upScale, y) + turns[3 * rolls + i]
    points[rolled].up = { x: x / upScale + 0, y: y / upScale + 0, z: z / upScale + 0 }
  }
  return yaw ? points.map((p) => turnPoint(p, yaw, true)) : points
}

/** A wall as the generated rides keep it: its id, where it is, its size, and what else it says. Where: its origin, the turn of its level
 * `right` about y and the lean of its `up` out of the wall, in radians. */
export type PackedWall = readonly [
  id: string, spot: readonly [x: number, y: number, z: number, yaw: number, lean: number], width: number, height: number,
  more?: Pick<WallSurface, 'perch' | 'dark'>,
]

/** Decimals of an angle: a wall 1,000 units wide ends within 0.05 of where it was built. */
const ANGLE_DIGITS = 4

export const packWall = ({ id, origin, right, up, width, height, ...more }: WallSurface): PackedWall => {
  const yaw = Math.atan2(-right.z, right.x)
  const lean = Math.atan2(up.x * Math.sin(yaw) + up.z * Math.cos(yaw), up.y)
  const spot = [origin.x, origin.y, origin.z, roundTo(yaw, ANGLE_DIGITS), roundTo(lean, ANGLE_DIGITS)] as const
  return Object.keys(more).length ? [id, spot, width, height, more] : [id, spot, width, height]
}

export const unpackWalls = (walls: readonly PackedWall[]): WallSurface[] =>
  walls.map(([id, [x, y, z, yaw, lean], width, height, more]) => {
    const [c, s, out] = [Math.cos(yaw), Math.sin(yaw), Math.sin(lean)]
    return { id, origin: { x, y, z }, right: { x: c, y: 0, z: -s }, up: { x: s * out, y: Math.cos(lean), z: c * out }, width, height, ...more }
  })
