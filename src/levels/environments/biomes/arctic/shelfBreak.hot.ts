/**
 * The shelf break's per-frame half (#1384; the timeline and the floe field are `shelfBreak.ts`), pure: every function takes
 * `t`, the level second now, and allocates nothing.
 */
import { CRACK_LENGTH, SHELF, SHELF_RAVINES, type Floe } from './shelfBreak'

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1)
const smooth = (x: number) => {
  const k = clamp01(x)
  return k * k * (3 - 2 * k)
}

/** Units of the crack's line drawn at level second `t` (0 before the crest, `CRACK_LENGTH` once it has run). */
export function crackFront(t: number): number {
  return CRACK_LENGTH * clamp01((t - SHELF.crackAt) / SHELF.crackS)
}

/** Units from the crack the sea has opened to at level second `t`. */
export function seaReach(t: number): number {
  return SHELF.revealReach * clamp01((t - SHELF.splitAt) / SHELF.splitS)
}

/** Whether the floes are out: from the moment the sea starts to open. */
export function shelfBroken(t: number): boolean {
  return t >= SHELF.splitAt
}

/** How far a floe has come apart from the shelf at level second `t`: 0 whole, 1 adrift; it starts once the sea reaches it. */
export function floeOpen(floe: Floe, t: number): number {
  const reached = SHELF.splitAt + (SHELF.splitS * Math.min(floe.fromCrack, SHELF.revealReach)) / SHELF.revealReach
  return smooth(t - reached)
}

export interface FloePose {
  x: number
  y: number
  z: number
  yaw: number
  tiltX: number
  tiltZ: number
  /** Radius scale: the slab's footprint. */
  scale: number
}

/** A floe at level second `t`, written into `out`: whole, it fits its neighbours; adrift, it has moved off the crack and rocks. */
export function floePose(floe: Floe, t: number, out: FloePose): FloePose {
  const open = floeOpen(floe, t)
  const drift = SHELF.spread * open
  const sway = Math.sin(0.23 * t + floe.phase) * 3 * open
  out.x = floe.x + floe.dx * drift - floe.dz * sway
  out.z = floe.z + floe.dz * drift + floe.dx * sway
  out.y = SHELF.waterY + Math.sin(0.9 * t + floe.phase) * 0.35 * open
  out.yaw = floe.yaw + 0.05 * Math.sin(0.17 * t + floe.phase) * open
  out.tiltX = 0.045 * Math.sin(0.7 * t + floe.phase) * open
  out.tiltZ = 0.045 * Math.cos(0.6 * t + floe.phase * 1.3) * open
  out.scale = floe.r * (SHELF.closedScale + (1 - SHELF.closedScale) * open)
  return out
}

/** Whether (x, z) is on the shelf: inside a ravine's floor or walls. */
export function onShelf(x: number, z: number): boolean {
  for (const r of SHELF_RAVINES) {
    const lx = r.bx - r.ax
    const lz = r.bz - r.az
    const u = clamp01(((x - r.ax) * lx + (z - r.az) * lz) / (lx * lx + lz * lz))
    if (Math.hypot(x - r.ax - u * lx, z - r.az - u * lz) < r.halfWidth + r.wall) return true
  }
  return false
}

/** The floe tops' height, where what stands on the broken shelf stands. */
export const FLOE_TOP = SHELF.waterY + SHELF.floeThickness / 2

/**
 * The ground an enemy stands on at (x, z), `ground` the terrain's: once the shelf has broken, nothing on it stands under the
 * sea, so the snowmen and the Yeti stand on the floes' tops.
 */
export function shelfFloor(ground: number, x: number, z: number, t: number): number {
  return shelfBroken(t) && ground < FLOE_TOP && onShelf(x, z) ? FLOE_TOP : ground
}
