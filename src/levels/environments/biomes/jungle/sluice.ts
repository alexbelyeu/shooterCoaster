/**
 * Shut the falls (#1416), level 8's shoot-to-trigger set piece, pure: the stone sluice gate on the waterfall's lip and
 * the shrine in the cliff behind its curtain. `SluiceShrine.tsx` draws and runs it.
 *
 * The gate's gold glyph takes hits while the car is between the drop and the run in to the falls (`GATE_WINDOW`, track
 * progress). At `HITS_TO_SHUT` the gate grinds shut and the water stops at the lip: the last of it falls away, so the
 * sheet dries from the lip down (`dryFront`) over `DRY_S`, leaving a few drips. Once it is dry the shrine's masks are
 * live, bonus targets (`SHRINE_MASK`, outside `maxScore`), and the car rides through no water. Not shut, the curtain
 * falls as it always did (#1224) and the masks are only dark shapes behind it.
 * Places are world units round the cliff (`config.ts` `CLIFF`): a bearing from its centre (`RideBuilder`'s headings: +z
 * at 0, +x at a quarter turn) and a radius out from it.
 */
import { SHRINE_MASK } from '@/levels/scoring'
import type { Vec3 } from '@/utils/vec3'
import { CLIFF, FALLS } from './config'
import { CURTAIN } from './curtain'

/** Each mask's collision target's id (the glyph's is `SLUICE_GLYPH_ID`). */
export const maskId = (i: number) => `${SHRINE_MASK.idPrefix}${i}`

/** Hits to shut the gate: a few seconds of a player's attention, about three of the model player's (3 hits a second). */
export const HITS_TO_SHUT = 8
/**
 * Track progress the glyph takes hits in: from the crest of the first drop, where the falls come into view, until the
 * sheet can still dry before the car reaches it (`sluice.test.ts` holds `DRY_S` of ride between it and the curtain).
 */
export const GATE_WINDOW = { from: 0.14, until: 0.45 } as const
/** Seconds from the gate shutting to the sheet dry at its foot. */
export const DRY_S = 1.8
/** The dry front's soft edge, as a share of the sheet's height: water thins out over it rather than ending in a line. */
export const DRY_SOFT = 0.08
/** Where the dry front ends: past the foot by its soft edge, so nothing of the sheet is left. */
export const DRY_END = 1 + DRY_SOFT

/** A point at `bearing` from the cliff's centre, `radius` out, `y` up (world). */
function aroundCliff<T extends Vec3>(bearing: number, radius: number, y: number, out: T): T {
  out.x = CLIFF.x + Math.sin(bearing) * radius
  out.y = y
  out.z = CLIFF.z + Math.cos(bearing) * radius
  return out
}

/**
 * The gate on the cliff's top over the lip, turned out from the cliff toward the drop and the cut (the curtain's arc is
 * centred on the ride behind it, so the gate sits a little round from its middle, toward where the rider comes from).
 * `foot` is the cliff's top over the pool's ground; the slab rides `lift` up between the posts while the water runs.
 */
export const GATE = {
  bearing: CURTAIN.bearing + 14 * (Math.PI / 180),
  radius: CLIFF.radius * 0.96,
  foot: FALLS.ground + FALLS.drop + 30,
  /** Between the posts, the slab's size, its glyph's radius (drawn) and its hit radius: the whole glyph and its rim. */
  width: 110,
  slabHeight: 70,
  lift: 34,
  postHeight: 120,
  glyphRadius: 26,
  hitRadius: 34,
} as const

/** The glyph's centre with the slab raised (open) and dropped (shut). */
export function glyphCentre<T extends Vec3>(shut: number, out: T): T {
  const y = GATE.foot + GATE.slabHeight / 2 + GATE.lift * (1 - shut)
  return aroundCliff(GATE.bearing, GATE.radius + 8, y, out)
}

/**
 * The shrine: a flat-backed alcove at the foot of the cliff behind the sheet, a little short of the middle of the car's
 * run behind it: the cliff bulges toward the run in, so further round it would be hidden behind the rock until the car
 * was beside it; here it stands ahead and to the left from the passage's exit until the car passes it. Its back wall
 * `back` out from the cliff's centre, `halfWidth` either side, `height` tall from the pool's ground.
 */
export const SHRINE = {
  bearing: CURTAIN.bearing - 8 * (Math.PI / 180),
  back: 203,
  halfWidth: 66,
  height: 92,
} as const

/** The masks on the shrine's back wall (as many as `SHRINE_MASK.count`, which `maxKills` counts): across (from its middle, toward the ride's way on positive) and up from the ground. */
const MASK_AT: readonly [number, number][] = [
  [-48, 64],
  [-16, 64],
  [16, 64],
  [48, 64],
  [-32, 30],
  [0, 30],
  [32, 30],
]
export const MASK_COUNT = MASK_AT.length
/** A mask's size (drawn) and hit radius, a little over its face. */
export const MASK_SIZE = { width: 20, height: 26, hitRadius: 15 } as const

/**
 * The shrine's frame: its back wall's middle on the ground, its across axis (`ax`, `az`, a unit vector along the wall)
 * and its out axis (`ox`, `oz`, toward the ride).
 */
export const SHRINE_FRAME = (() => {
  const ox = Math.sin(SHRINE.bearing)
  const oz = Math.cos(SHRINE.bearing)
  return { x: CLIFF.x + ox * SHRINE.back, y: FALLS.ground, z: CLIFF.z + oz * SHRINE.back, ax: oz, az: -ox, ox, oz }
})()

/** A point in the shrine's frame (`across` the wall, `up` from the ground, `out` from the back wall) in the world. */
export function shrinePoint<T extends Vec3>(across: number, up: number, out: number, result: T): T {
  const f = SHRINE_FRAME
  result.x = f.x + f.ax * across + f.ox * out
  result.y = f.y + up
  result.z = f.z + f.az * across + f.oz * out
  return result
}

/** Mask `i`'s face centre, standing proud of the back wall. */
export function maskCentre<T extends Vec3>(i: number, out: T): T {
  const [across, up] = MASK_AT[i]
  return shrinePoint(across, up, 4, out)
}

/** The gate's hits and when it shut (level seconds; null while it stands open). */
export interface SluiceState {
  hits: number
  shutAt: number | null
}

export function createSluice(): SluiceState {
  return { hits: 0, shutAt: null }
}

export function resetSluice(s: SluiceState): void {
  s.hits = 0
  s.shutAt = null
}

/** Whether the glyph takes a hit with the car at track progress `progress`: inside the window and not shut yet. */
export function gateOpen(s: SluiceState, progress: number): boolean {
  return s.shutAt === null && progress >= GATE_WINDOW.from && progress < GATE_WINDOW.until
}

/** A hit on the glyph at level time `t`, the car at `progress`. True when it shuts the gate. */
export function hitGate(s: SluiceState, t: number, progress: number): boolean {
  if (!gateOpen(s, progress)) return false
  s.hits += 1
  if (s.hits < HITS_TO_SHUT) return false
  s.shutAt = t
  return true
}

/**
 * How far down the sheet it has run dry at `t`, as a share of its height from the lip (0, the water running, to
 * `DRY_END`, all gone): the last water off the lip falls freely, so the front gathers speed as it goes down.
 */
export function dryFront(s: SluiceState, t: number): number {
  if (s.shutAt === null) return 0
  const u = Math.min(1, Math.max(0, (t - s.shutAt) / DRY_S))
  return u * u * DRY_END
}

/** How much water is left at `down` (0 the lip, 1 the foot) with the dry front at `front`: 1 below it, 0 above (the shader's edge). */
export function wetAt(front: number, down: number): number {
  const e = Math.min(1, Math.max(0, (down - (front - DRY_SOFT)) / DRY_SOFT))
  return e * e * (3 - 2 * e)
}

/** The sheet's `down` (0 the lip, 1 the foot) at world height `y`. */
export function sheetDown(y: number): number {
  return 1 - (y - FALLS.ground) / FALLS.drop
}

/**
 * Track progress the masks wake at: the car out of the temple's passage, the shrine ahead. Before it they are specks
 * a few hundred units off, all inside one aim-assist circle (the `challenge` gate's bunching).
 */
export const SHRINE_WAKE = 0.43

/** Whether the shrine's masks are live at `t` with the car at `progress`: the gate shut, the sheet in front of them dry, the car near. */
export function shrineLive(s: SluiceState, t: number, progress: number): boolean {
  return s.shutAt !== null && t - s.shutAt >= DRY_S && progress >= SHRINE_WAKE
}

/** How far the slab has dropped, 0 (raised) to 1 (shut), over `SLAB_S` from the gate shutting. */
export const SLAB_S = 0.6
export function slabDrop(s: SluiceState, t: number): number {
  if (s.shutAt === null) return 0
  const u = Math.min(1, Math.max(0, (t - s.shutAt) / SLAB_S))
  return u * u
}
