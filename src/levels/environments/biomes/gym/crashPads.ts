import { PIT, toWorld, type Vec3 } from './blockout'
import { GYM_SCALE } from './scale'

/**
 * Level 6's crash pads (#1394): climbing crash pads folded in half on the pit's mats, two rats sitting on each. Shoot a
 * pad's buckle and it springs open flat (`padOpen`), flipping its rats high over the pit (`flipAt`) to tumble across
 * the rider's view for about 2 s, worth `FLIPPED` each, before they land and run. Pure; `CrashPads.tsx` draws the pads
 * and `Rat.tsx` flies the rats.
 */

/** A pad folded (blockout metres): its length, depth and folded height; open, it is twice as long and half as high. */
export const PAD = { w: 1.4, d: 0.9, h: 0.5, openSeconds: 0.4 } as const

/**
 * Where the pads lie (blockout metres): two by the climb out of the pit (33–35 s), two in its south half, which the
 * helix looks down at (39–41 s). Each turns 90°, so it opens toward -z, across both views, and its rats fly across them.
 */
const SPOTS: readonly { x: number; z: number }[] = [
  { x: 16.8, z: 27.5 },
  { x: 17.2, z: 35.8 },
  { x: 16.5, z: 14 },
  { x: 12.5, z: 18.5 },
]
export const PAD_YAW = Math.PI / 2

/** The pads' centres in world units, on the mats. */
export const PADS: readonly Vec3[] = SPOTS.map((s) => toWorld({ x: s.x, y: PIT.floorY + PIT.mats, z: s.z }))

/** The flight: gravity (world units / s²) and each seat's apex over the pad and landing distance (metres). */
const FLIP = { gravity: 12 * GYM_SCALE, apex: [5, 6.5, 8], reach: [2.5, 3.5], fan: 0.6 } as const

/** A rat's flight off its pad: from `from`, launched at `v`, landing on the mats `airtime` seconds later. */
export interface Flight {
  from: Vec3
  v: Vec3
  airtime: number
}

/** Pad-local x → world, the way three turns a group `PAD_YAW` about y. */
const along = (centre: Vec3, local: number, side = 0): Vec3 => ({
  x: centre.x + local * Math.cos(PAD_YAW) + side * Math.sin(PAD_YAW),
  y: centre.y,
  z: centre.z - local * Math.sin(PAD_YAW) + side * Math.cos(PAD_YAW),
})

/**
 * Two seats a pad, a quarter of its length either side of its middle, on its top (+1, where a rat's feet stand). Each rat is
 * thrown over the fold, the pad's +x, fanned out to one side or the other, at its own apex, so no two fly together.
 */
export const FLIGHTS: readonly Flight[] = PADS.flatMap((centre, p) =>
  [-1, 1].map((k, i) => {
    const from = along(centre, (k * PAD.w * GYM_SCALE) / 4)
    from.y += PAD.h * GYM_SCALE + 1
    const apex = FLIP.apex[(p + i) % 3] * GYM_SCALE
    const fall = from.y - centre.y + apex
    const airtime = Math.sqrt((2 * apex) / FLIP.gravity) + Math.sqrt((2 * fall) / FLIP.gravity)
    const reach = FLIP.reach[(p + i) % 2] * GYM_SCALE
    const to = along(from, reach * Math.cos(FLIP.fan * k), reach * Math.sin(FLIP.fan * k))
    return { from, v: { x: (to.x - from.x) / airtime, y: Math.sqrt(2 * FLIP.gravity * apex), z: (to.z - from.z) / airtime }, airtime }
  }),
)

/** The seat a rat spawned at (`FLIGHTS[i].from`), or -1. */
export function seatAt(p: Vec3): number {
  return FLIGHTS.findIndex((f) => Math.abs(f.from.x - p.x) + Math.abs(f.from.z - p.z) < 1)
}

/** Where a flight is `t` seconds after its pad opened, into `out`; true once it has landed (`out` is then its landing spot). */
export function flipAt(f: Flight, t: number, out: Vec3): boolean {
  const s = Math.min(t, f.airtime)
  out.x = f.from.x + f.v.x * s
  out.y = f.from.y + f.v.y * s - (FLIP.gravity * s * s) / 2
  out.z = f.from.z + f.v.z * s
  return t >= f.airtime
}

/** 0 folded … 1 flat, `age` seconds after the buckle was shot: it springs open fast and settles flat. */
export function padOpen(age: number): number {
  const u = Math.min(1, Math.max(0, age / PAD.openSeconds))
  return 1 - (1 - u) ** 3
}

/** Which pads are open this run: set by `CrashPads.tsx` as a buckle is shot, read by the rats sitting on it. */
export const PAD_OPENED: boolean[] = PADS.map(() => false)
