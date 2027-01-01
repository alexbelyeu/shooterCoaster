/**
 * Shut the falls (#1416), pure: `HITS_TO_SHUT` hits on the sluice gate's glyph inside `GATE_WINDOW` shut it, the sheet
 * dries from the lip down over `DRY_S`, then the shrine's masks behind it are live bonus targets (counted in `maxScore`).
 * Places are a bearing from the cliff's centre (`RideBuilder`'s headings) and a radius out from it. Drawn by `SluiceShrine.tsx`.
 */
import { clamp01 } from '@/utils/ease'
import { SHRINE_MASK } from '@/levels/scoring'
import { smoothstep } from '@/utils/ease'
import type { Vec3 } from '@/utils/vec3'
import { CLIFF, CLIFF_RADIUS, FALLS, FALLS_SITE } from './config'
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

/** The gate on the cliff's top over the lip, a little round from the curtain's middle toward where the rider comes from; the slab rides `lift` up while the water runs. */
export const GATE = {
  radius: CLIFF_RADIUS * 0.96,
  foot: FALLS_SITE.y + FALLS.drop + 30,
  /** Between the posts, the slab's size, its glyph's radius (drawn) and its hit radius: the whole glyph and its rim. */
  width: 110,
  slabHeight: 70,
  lift: 34,
  postHeight: 120,
  glyphRadius: 26,
  hitRadius: 34,
} as const
export const GATE_BEARING = CURTAIN.bearing + 14 * (Math.PI / 180)

/** The glyph's centre with the slab raised (open) and dropped (shut). */
export function glyphCentre<T extends Vec3>(shut: number, out: T): T {
  const y = GATE.foot + GATE.slabHeight / 2 + GATE.lift * (1 - shut)
  return aroundCliff(GATE_BEARING, GATE.radius + 8, y, out)
}

/** The shrine's alcove behind the sheet, short of the run's middle: further round, the cliff's bulge hides it until the car is beside it. */
export const SHRINE = {
  back: 203,
  halfWidth: 66,
  height: 92,
} as const
export const SHRINE_BEARING = CURTAIN.bearing - 8 * (Math.PI / 180)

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

/** The back wall's middle on the ground, its across axis (`ax`, `az`) and its out axis toward the ride (`ox`, `oz`). */
export const SHRINE_FRAME = (() => {
  const ox = Math.sin(SHRINE_BEARING)
  const oz = Math.cos(SHRINE_BEARING)
  return { x: CLIFF.x + ox * SHRINE.back, y: FALLS_SITE.y, z: CLIFF.z + oz * SHRINE.back, ax: oz, az: -ox, ox, oz }
})()

/** A point in the shrine's frame (`across` the wall, `up` from the ground, `out` from the back wall) in the world. */
export function shrinePoint<T extends Vec3>(across: number, up: number, out: number, result: T): T {
  result.x = SHRINE_FRAME.x + SHRINE_FRAME.ax * across + SHRINE_FRAME.ox * out
  result.y = SHRINE_FRAME.y + up
  result.z = SHRINE_FRAME.z + SHRINE_FRAME.az * across + SHRINE_FRAME.oz * out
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

/**
 * The run's sluice while the `sluice` mechanic is mounted (`SluiceShrine` owns it), else null: the curtain (`Features.tsx`)
 * and its splash (`CurtainSplash`) run dry from it.
 */
export const mountedSluice: { state: SluiceState | null } = { state: null }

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
  const u = clamp01((t - s.shutAt) / DRY_S)
  return u * u * DRY_END
}

/** How much water is left at `down` (0 the lip, 1 the foot) with the dry front at `front`: 1 below it, 0 above (the shader's edge). */
export function wetAt(front: number, down: number): number {
  return smoothstep((down - (front - DRY_SOFT)) / DRY_SOFT)
}

/** The sheet's `down` (0 the lip, 1 the foot) at world height `y`. */
export function sheetDown(y: number): number {
  return 1 - (y - FALLS_SITE.y) / FALLS.drop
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
  const u = clamp01((t - s.shutAt) / SLAB_S)
  return u * u
}

/**
 * The glyph's tell while it waits, from the first sight of the falls through the gate's window (#2080): a beat `rate`
 * times a second, 0 to 1, that brightens its unlit gold by up to `depth` and swells a halo `haloRadius` across behind it
 * to `haloOpacity`, so a first-time rider has something to aim at from the approach. A hit kicks the gold by `hitKick`;
 * once shut the gold dulls to `shut` and the halo goes out.
 */
export const GLYPH_GLOW = { rate: 1.2, depth: 0.9, hitKick: 0.8, shut: 0.4, haloRadius: 70, haloOpacity: 0.7 } as const
function glyphBeat(t: number): number {
  const b = 0.5 - 0.5 * Math.cos(t * GLYPH_GLOW.rate * 2 * Math.PI)
  return b * b
}
/** The glyph's brightness (its gold scaled) at `t`, `flash` 1 at a hit and fading. */
export function glyphGlow(s: SluiceState, t: number, flash: number): number {
  if (s.shutAt !== null) return GLYPH_GLOW.shut
  return 1 + GLYPH_GLOW.depth * glyphBeat(t) + GLYPH_GLOW.hitKick * flash
}
/** The halo's opacity at `t`: 0 once shut. */
export function glyphHalo(s: SluiceState, t: number): number {
  return s.shutAt !== null ? 0 : GLYPH_GLOW.haloOpacity * (0.35 + 0.65 * glyphBeat(t))
}
