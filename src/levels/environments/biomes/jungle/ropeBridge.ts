import type { BridgeSlot, BridgeSpec } from '@/entities/spawning/bridgeSpec'
import type { Rng } from '@/utils/rng'
import type { Vec3 } from '@/utils/vec3'

/**
 * Level 8's rope bridge (#1417): shoot both anchor ropes on the near rim while the cut is open and the deck swings down from
 * the far anchor into the gorge, its riders falling as kills. `u` runs along the deck from the near anchor (0) to the far one (1), `v` across it (-1 west .. 1 east).
 */

/** The span: parallel to the rails at the jump (x 1539) and far enough east that the car's flight never nears it; its anchors on the rims (`ropeBridge.test.ts`). */
export const ROPE_BRIDGE = {
  x: 1659,
  near: { z: -700, y: 183 },
  far: { z: -410, y: 215 },
  /** Half the deck's width, and how far its belly hangs under the anchors' chord at rest. */
  halfWidth: 22,
  sag: 34,
  planks: 30,
  rail: 16,
  /** The posts on the near rim: their height over the anchor, and the shot's reach round each rope's wrap. */
  postHeight: 30,
  ropeHitRadius: 16,
  /** A rider's size against a wall spider's: its legs reach over the deck's edges, not past the hand ropes. */
  riderScale: 0.6,
} as const

/** The popup on a rider the cut sends down (#1417): no banner, which would cover the fall. */
export const CUT_LOOSE = 'Cut Loose!'

/** The near rim's post on `side` (-1 west, 1 east): its foot, into `out`. */
export function postFoot(side: number, out: Vec3): Vec3 {
  out.x = ROPE_BRIDGE.x + side * (ROPE_BRIDGE.halfWidth + 6)
  out.y = ROPE_BRIDGE.near.y
  out.z = ROPE_BRIDGE.near.z - 10
  return out
}

/** The frayed wrap round a post, the rope's end the shot cuts: two thirds of the way up it. */
export function ropeWrap<T extends Vec3>(side: number, out: T): T {
  postFoot(side, out)
  out.y += ROPE_BRIDGE.postHeight * 0.65
  return out
}

export const ANCHOR_ROPES = 2

/** The chord's length, anchor to anchor, and its slope (radians, the near end below the far one when positive). */
const CHORD = Math.hypot(ROPE_BRIDGE.far.z - ROPE_BRIDGE.near.z, ROPE_BRIDGE.far.y - ROPE_BRIDGE.near.y)
const REST_SLOPE = Math.atan2(ROPE_BRIDGE.far.y - ROPE_BRIDGE.near.y, ROPE_BRIDGE.far.z - ROPE_BRIDGE.near.z)

/** The swing after the second cut, in game seconds: falls about the far anchor to the hang in `dropS`, overshoots and settles. */
export const SWING = { dropS: 0.85, overshoot: 0.22, periodS: 1.3, decay: 1.8 } as const

/** How far round the deck has swung from rest when the hang is straight down. */
export const HANG = Math.PI / 2 - REST_SLOPE

export interface BridgePose {
  /** Radians the deck has turned about the far anchor from rest, its near end down. */
  angle: number
  /** How much of the rest sag is left, 1 at rest to 0 hanging taut. */
  sag: number
}

export function restPose(): BridgePose {
  return { angle: 0, sag: 1 }
}

/** The pose `age` game seconds after the second rope was cut; a negative age is the bridge at rest. */
export function swingBridge(age: number, out: BridgePose): BridgePose {
  if (age <= 0) {
    out.angle = 0
    out.sag = 1
    return out
  }
  if (age < SWING.dropS) {
    const k = 1 - Math.cos((age / SWING.dropS) * (Math.PI / 2))
    out.angle = HANG * k
    out.sag = 1 - k
    return out
  }
  const t = age - SWING.dropS
  out.angle = HANG + SWING.overshoot * Math.exp(-SWING.decay * t) * Math.sin(((2 * Math.PI) / SWING.periodS) * t)
  out.sag = 0
  return out
}

/** A point on the deck (`u` along from the near anchor, `v` across, `lift` over it) in the pose, into `out`. */
export function deckPoint(pose: BridgePose, u: number, v: number, lift: number, out: Vec3): Vec3 {
  const back = (1 - u) * CHORD
  const a = REST_SLOPE + pose.angle
  const belly = 4 * u * (1 - u) * ROPE_BRIDGE.sag * pose.sag
  out.x = ROPE_BRIDGE.x + v * ROPE_BRIDGE.halfWidth
  out.y = ROPE_BRIDGE.far.y - back * Math.sin(a) - belly + lift * Math.cos(a)
  out.z = ROPE_BRIDGE.far.z - back * Math.cos(a) - lift * Math.sin(a)
  return out
}

/** The deck's slope at `u` in the pose (radians, rising toward the far anchor when positive): how a rider on it leans. */
export function deckSlope(pose: BridgePose, u: number): number {
  const a = REST_SLOPE + pose.angle
  return Math.atan2(CHORD * Math.sin(a) - 4 * (1 - 2 * u) * ROPE_BRIDGE.sag * pose.sag, CHORD * Math.cos(a))
}

export type { BridgeSlot }

/** Spread along the deck's far 70%, alternating sides, so a cut never drops one aim-assist circle's worth (`challenge`'s bunching). */
export function bridgeSlots(count: number, rng: Rng): BridgeSlot[] {
  return Array.from({ length: count }, (_, i) => ({
    u: 0.3 + (0.65 * (i + rng.range(0.2, 0.8))) / count,
    v: (i % 2 ? 1 : -1) * rng.range(0.15, 0.45),
  }))
}

/**
 * Crossing speeds in deck lengths a second (`hurry` once the cut has closed), the fall's length before a rider is a kill,
 * and `boardS`: the pack boards after its wave arrives, out of the curtain's spray, so the cut drops them, not single picks.
 */
export const RIDERS = { crawl: 0.035, hurry: 0.25, fallS: 0.9, gravity: 900, boardS: 3 } as const

/** Radians of swing at which a rider at `u` loses its footing. */
export function letGo(u: number): number {
  return HANG * (0.3 + 0.55 * u)
}

/** Where a rider that started at `u` is after `seconds` of crossing, the last `hurried` of them in a hurry; at or past 0 it is off the bridge. */
export function crossedTo(u: number, seconds: number, hurried: number): number {
  const steady = Math.max(0, seconds - hurried)
  return u - RIDERS.crawl * steady - RIDERS.hurry * Math.min(seconds, hurried)
}

/** How long before the booster the cut opens, in track fraction (~2 s of the run down the valley, the bridge in plain view). */
export const CUT_WINDOW = 0.05

/** Whether the ropes can be cut at track fraction `progress`: the `CUT_WINDOW` before `closeT`, the jump's booster, so the bridge falls in view. */
export function ropesOpen(progress: number, closeT: number): boolean {
  return progress >= closeT - CUT_WINDOW && progress < closeT
}

/** The jungle's bridge for the spawner (`BiomeDefinition.bridge`): its riders' slots and where each stands on the deck at rest. */
export const JUNGLE_BRIDGE: BridgeSpec = {
  slots: bridgeSlots,
  restPoint: (slot, out) => deckPoint(restPose(), slot.u, slot.v, 0, out),
}
