/**
 * The shelf break's per-frame half (#1384; the timeline and the floe field are `shelfBreak.ts`), pure: every function takes
 * `t`, the level second now, and allocates nothing.
 */
import { CRACK_LENGTH, CRACK_PATH, SHELF, SHELF_RAVINES, type Floe } from './shelfBreak'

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

/** Units from (x, z) to the crack's line (`fromCrack` in `shelfBreak.ts`, without its direction). */
export function crackDistance(x: number, z: number): number {
  let best = Infinity
  for (let i = 0; i < CRACK_PATH.length - 1; i++) {
    const ax = CRACK_PATH[i][0]
    const az = CRACK_PATH[i][1]
    const lx = CRACK_PATH[i + 1][0] - ax
    const lz = CRACK_PATH[i + 1][1] - az
    const u = clamp01(((x - ax) * lx + (z - az) * lz) / (lx * lx + lz * lz))
    best = Math.min(best, Math.hypot(x - ax - u * lx, z - az - u * lz))
  }
  return best
}

/** How far the sea has come in at a point `fromCrack` units from the crack at level second `t`: 0 before it reaches it, 1 a second after. */
function seaIn(fromCrack: number, t: number): number {
  return smooth(t - SHELF.splitAt - (SHELF.splitS * Math.min(fromCrack, SHELF.revealReach)) / SHELF.revealReach)
}

/** How far a floe has come apart from the shelf at level second `t`: 0 whole, 1 adrift; it starts once the sea reaches it. */
export function floeOpen(floe: Floe, t: number): number {
  return seaIn(floe.fromCrack, t)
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

/**
 * A floe at level second `t`, written into `out`: whole, it fits its neighbours just over the snow; once the sea reaches it, it
 * floats up to the surface, moves off the crack and rocks.
 */
export function floePose(floe: Floe, t: number, out: FloePose): FloePose {
  const open = floeOpen(floe, t)
  const drift = SHELF.spread * open
  const sway = Math.sin(0.23 * t + floe.phase) * 3 * open
  out.x = floe.x + floe.dx * drift - floe.dz * sway
  out.z = floe.z + floe.dz * drift + floe.dx * sway
  out.y = SHELF.waterY - SHELF.floeRise * (1 - open) + Math.sin(0.9 * t + floe.phase) * 0.35 * open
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

/** Where what stands on the broken shelf stands: `wade` under the sea, so its feet are in the water between the floes and in a floe's snow on one. */
export const STAND_Y = SHELF.waterY - SHELF.wade

/**
 * The ground an enemy stands on at (x, z), `ground` the terrain's: once the sea has come in over the shelf there, nothing
 * on it stands under the sea or over it, so the snowmen and the Yeti rise with the floes to `STAND_Y`. Not on the floes'
 * tops: a snowman walks 90-180 units a second and a floe is ~35 across, so standing on one would step it up and down
 * several times a second.
 */
export function shelfFloor(ground: number, x: number, z: number, t: number): number {
  if (ground >= STAND_Y || !shelfBroken(t) || !onShelf(x, z)) return ground
  return ground + (STAND_Y - ground) * seaIn(crackDistance(x, z), t)
}
