/**
 * The shelf break's per-frame half (#1384; the timeline and the floe field are `shelfBreak.ts`), pure: every function takes
 * `t`, the level second now, and allocates nothing.
 */
import { clamp01 } from '@/utils/ease'
import { smoothstep } from '@/utils/ease'
import { segmentDistance } from '@/utils/terrainNoise'
import { CRACK_LENGTH, CRACK_PATH, SHELF_BOUNDS, type Floe, type Serac } from './shelfBreak'
import * as SHELF from './shelf'

/** Units of the crack's line drawn at level second `t` (0 before the crest, `CRACK_LENGTH` once it has run). */
export function crackFront(t: number): number {
  return CRACK_LENGTH * clamp01((t - SHELF.crackAt) / SHELF.crackS)
}

/** Units from the crack the sea has opened to at level second `t`. */
export function seaReach(t: number): number {
  return SHELF.revealReach * clamp01((t - SHELF.splitAt) / SHELF.splitS)
}

/** The sea's height where it is drawn at (x, z) at level second `t`; -Infinity where it hasn't opened. */
export function seaLevel(x: number, z: number, t: number): number {
  if (!shelfBroken(t) || x < SHELF_BOUNDS.minX || x > SHELF_BOUNDS.maxX || z < SHELF_BOUNDS.minZ || z > SHELF_BOUNDS.maxZ) return -Infinity
  return crackDistance(x, z) <= seaReach(t) ? SHELF.waterY : -Infinity
}

/** Whether the floes are out: from the moment the sea starts to open. */
export function shelfBroken(t: number): boolean {
  return t >= SHELF.splitAt
}

/** Units from (x, z) to the crack's line (`fromCrack` in `shelfBreak.ts`, without its direction). */
export function crackDistance(x: number, z: number): number {
  const [[ax, az], [bx, bz], [cx, cz]] = CRACK_PATH
  return Math.min(segmentDistance(x, z, ax, az, bx, bz), segmentDistance(x, z, bx, bz, cx, cz))
}

/** How far the sea has come in at a point `fromCrack` units from the crack at level second `t`: 0 before it reaches it, 1 a second after. */
function seaIn(fromCrack: number, t: number): number {
  return smoothstep(t - SHELF.splitAt - (SHELF.splitS * Math.min(fromCrack, SHELF.revealReach)) / SHELF.revealReach)
}

/** How far a floe has come apart from the shelf at level second `t`: 0 whole, 1 adrift; it starts once the sea reaches it. */
export function floeOpen(floe: Floe, t: number): number {
  return seaIn(floe.fromCrack, t)
}

/** With the last fall every floe stands on end, then slides under, in this long. */
const CAPSIZE_S = 1.6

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
 * floats up to the surface, moves off the crack and rocks; the Yeti's last fall capsizes it (#2727).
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
  const over = clamp01((t - CALVED[2]) / CAPSIZE_S)
  out.y -= 60 * over ** 3
  out.tiltX += 1.5 * smoothstep(over * 2)
  return out
}

/** Whether (x, z) is on the shelf: inside a ravine's floor or walls. */
export function onShelf(x: number, z: number): boolean {
  for (const r of SHELF.SHELF_RAVINES) {
    if (segmentDistance(x, z, r.ax, r.az, r.bx, r.bz) < r.halfWidth + r.wall) return true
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

/** The level second each of the valley's falls began (`CLIFFS`), Infinity while its ice stands. */
export const CALVED = [Infinity, Infinity, Infinity]

/** Stands every fall's ice back up: the run or level owns this, never the boss that brings it down. */
export function resetCalved(): void {
  CALVED.fill(Infinity)
}

/** The Yeti's landing brings fall `fall` down, and with `rest` every one after it; a fall comes down once. */
export function calve(fall: number, t: number, rest = false): void {
  for (let i = fall; i < (rest ? CALVED.length : fall + 1); i++) CALVED[i] = Math.min(CALVED[i], t)
}

const SINK_S = 1.3
/** Units a second a fall's brash runs out over the sea, and how far the first fall's goes. */
const BRASH_SPEED = 1300
export const FIRST_BRASH = 270

/** A serac at level second `t`; `scale` is its radius. */
export function seracPose(serac: Serac, t: number, out: FloePose): FloePose {
  const u = clamp01((t - CALVED[serac.fall]) / SINK_S)
  out.x = serac.x
  out.z = serac.z
  out.y = SHELF.floorY + serac.height * (0.5 - 1.1 * u * u)
  out.yaw = serac.yaw
  out.tiltX = 0.5 * u * u
  out.tiltZ = 0.05 * serac.yaw - 0.15
  out.scale = serac.r
  return out
}

export function brashReach(fall: number, t: number): number {
  return BRASH_SPEED * Math.max(0, t - CALVED[fall])
}

/** How far the aurora has come down onto the water after the last fall: 0 up in the sky, 1 down. It waits for the floes to go under, so the dark sea is a picture of its own (#2727);
 * not when the Yeti boards before his second fall: the sea has been dark for a while by then, one picture for 6 s of a fast player's fight (#3407). */
export function auroraDown(t: number): number {
  return smoothstep((t - CALVED[2] - (CALVED[1] === CALVED[2] ? 0.2 : 2.2)) / 1.2)
}
