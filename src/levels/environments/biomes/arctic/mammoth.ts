/**
 * The Mammoth in the Glacier (#1383), level 4's shoot-to-trigger set piece, pure: a woolly mammoth frozen in a block of
 * glacier ice inside the bobsled helix, and its stampede round the helix once it is shot free. `Mammoth.tsx`
 * draws and runs it.
 *
 * The block faces the approach to the helix (the straight east along z -1156), the only stretch that looks into the
 * helix: once the car circles it, the helix's floor sits beside the rider, not ahead. Each hit on the block cracks it;
 * `CRACK_HITS` before `ICE_WINDOW` closes and it bursts. From `RUN.from` the mammoth breaks out of the helix and leads
 * the car round its outer floor, side-on ahead of the seat, and flings the snowmen in its way: each one the rider's kill.
 * Not freed, it stays frozen. The ice keeps level seconds, the run the ride's (`rideSeconds`); places are world units on
 * the arctic ride (`arcticTrack.ts`).
 */
import { smoothstep } from '@/utils/ease'

/** The ice block's collision target id; the e2e hook spells it out (its test pins that), so the hook doesn't pull this module into a shared chunk (the shared JS budget). */
export const ICE_BLOCK_ID = 'mammoth-ice'

/** The helix's axis, and the car's phase round it (degrees, `atan2(z, x)` from the axis): a turn every ~9.4 s from 29 s. */
export const HELIX = { x: 1754, z: -936 } as const
const RIDER_PHASE_AT_29 = -64
const RIDER_DEG_PER_S = 38.5

const DEG = Math.PI / 180
const polar = (phaseDeg: number, r: number, out: { x: number; z: number }) => {
  out.x = HELIX.x + r * Math.cos(phaseDeg * DEG)
  out.z = HELIX.z + r * Math.sin(phaseDeg * DEG)
}

/**
 * The ride's seconds on the helix from its track parameter (`rideProgress`): slow-mo holds the car back and not the level
 * timer, and a mammoth on level time runs far ahead of a late car and pulls up in front of the Yeti.
 */
export const rideSeconds = (progress: number) => 40 + (progress - 0.494) / 0.013

/** The block, on the helix's east floor: ahead of the approach (`approachSight` in the test) from 23 s, clear of the rails. */
const BLOCK_R = 110
export const BLOCK = { x: HELIX.x + BLOCK_R, z: HELIX.z } as const
/** The block's measures (half its width and its height, from the ground), and its hit radius about `BLOCK_CENTRE_Y` up. */
export const BLOCK_SIZE = { halfWidth: 44, height: 64, hitRadius: 46 } as const
export const BLOCK_CENTRE_Y = 32

/** Level seconds the block takes hits: the approach, while it is ahead of the car. */
export const ICE_WINDOW = { from: 22, until: 29 } as const
/** Hits that burst it: at the blaster's 16 shots a second about a second of steady fire, misses included. */
export const CRACK_HITS = 12

export interface MammothState {
  hits: number
  /** When it burst free; null while frozen. */
  freedAt: number | null
}

export function createMammoth(): MammothState {
  return { hits: 0, freedAt: null }
}

export function resetMammoth(s: MammothState): void {
  s.hits = 0
  s.freedAt = null
}

/** Whether the block takes a hit at `t`: inside the window, and still whole. */
export function iceOpen(s: MammothState, t: number): boolean {
  return s.freedAt === null && t >= ICE_WINDOW.from && t < ICE_WINDOW.until
}

/** A hit on the block at `t`. True when it bursts the ice. */
export function crack(s: MammothState, t: number): boolean {
  if (!iceOpen(s, t)) return false
  s.hits += 1
  if (s.hits < CRACK_HITS) return false
  s.freedAt = t
  return true
}

/** How far the cracks have spread, 0 (clear ice) to 1 (burst). */
export function crackFraction(s: MammothState): number {
  return s.freedAt === null ? Math.min(1, s.hits / CRACK_HITS) : 1
}

/**
 * The stampede, in ride seconds: over `JOIN` it keeps inside the rails, then breaks out where they are over its back; from
 * `until` it pulls up over `STOP_S`, so the car is past it before the Yeti rises.
 */
export const RUN = { from: 29.2, until: 36.4 } as const
const JOIN = { until: 32.2, outFrom: 0.5 } as const
export const STOP_S = 2.1
export const RING_R = 380
/** Degrees ahead of the car: less, and it misses the brutes as they rise. */
const LEAD = 52
/** Turned this far in from its way (radians), so the seat sees its flank, tusks and trunk, not its rump. */
const DRIFT = 0.4
/** Its size once out: the block only fits it at 1. */
const LOOSE_SCALE = 1.5

const ringPhase = (t: number) => RIDER_PHASE_AT_29 + RIDER_DEG_PER_S * (t - 29) + LEAD

/** The mammoth's place at `t` (frozen in its block before the run, or not freed). */
function placeAt(t: number, out: { x: number; z: number }): void {
  if (t <= RUN.from) {
    polar(0, BLOCK_R, out)
    return
  }
  if (t < JOIN.until) {
    const u = (t - RUN.from) / (JOIN.until - RUN.from)
    polar(ringPhase(t) * smoothstep(u), BLOCK_R + (RING_R - BLOCK_R) * smoothstep((u - JOIN.outFrom) / (1 - JOIN.outFrom)), out)
    return
  }
  // Pulling up: the car's pace easing to a stand over `STOP_S`.
  const over = Math.max(0, t - RUN.until)
  polar(ringPhase(t) - (RIDER_DEG_PER_S * over * over) / (2 * STOP_S), RING_R, out)
}

export interface MammothPose {
  x: number
  z: number
  /** Its heading, radians about +y from +z (three.js yaw for a model facing +z). */
  heading: number
  scale: number
  /** Whether it is on the move. */
  running: boolean
}

const _ahead = { x: 0, z: 0 }

/** Frozen, it faces the approach (south-west, toward the car at ~25 s): the block's cracks spread over that side. */
export const FROZEN_HEADING = Math.atan2(1360 - BLOCK.x, -1156 - BLOCK.z)

/** Where the mammoth stands at ride second `t`, freed at `freedAt` (null: frozen in the block, facing the approach). */
export function mammothPose(t: number, freedAt: number | null, out: MammothPose): MammothPose {
  const end = RUN.until + STOP_S
  const moved = freedAt !== null && t > RUN.from
  out.running = moved && t < end
  // Held just short of its stop once it has pulled up, so its heading stays the way it came.
  const at = moved ? Math.min(t, end - 0.05) : RUN.from
  placeAt(at, out)
  const loose = smoothstep((at - RUN.from) / (JOIN.until - RUN.from))
  out.scale = 1 + (LOOSE_SCALE - 1) * loose
  placeAt(at + 0.05, _ahead)
  out.heading = moved ? Math.atan2(_ahead.x - out.x, _ahead.z - out.z) - DRIFT * loose : FROZEN_HEADING
  return out
}

/** How near (XZ) its path a snowman must stand to be flung, and how far over the ground it can be (no skua). */
export const FLING_RADIUS = 80 * LOOSE_SCALE
export const FLING_HEIGHT = 50

/** Whether the mammoth at `m` flings an enemy at (`x`, `y`, `z`), the ground there at `groundY`. */
export function flings(m: MammothPose, x: number, y: number, z: number, groundY: number): boolean {
  if (!m.running) return false
  const dx = x - m.x
  const dz = z - m.z
  return dx * dx + dz * dz < FLING_RADIUS * FLING_RADIUS && y - groundY < FLING_HEIGHT
}
