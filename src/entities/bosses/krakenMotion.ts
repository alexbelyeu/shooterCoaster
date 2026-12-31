import type { HeightFunction } from '@/utils/terrainNoise'
import type { Rng } from '@/utils/rng'
import type { TrackIndex } from '@/levels/environments/shared/trackClearance'
import type { Vec3 } from '@/utils/vec3'
import type { ArcTable } from '@/track/arcLength'
import { WATER_Y } from '@/entities/spawning/enemyPlacement'
import { KRAKEN_TENTACLE } from './bossBodies'

/**
 * The Kraken's sizes, surfacing rules and shapes; a tentacle bends in its vertical plane, `u` along `out` (away from the rider), `y` up.
 * Its per-frame motion, pure and allocation-free, is in `krakenMotion.hot.ts`.
 */

/** Surfacing spots: this far from the camera, within `yaw` radians of where it looks (inside the frame on 16:9 and on a phone). */
export const SPOTS = {
  tentacle: { distMin: 550, distMax: 1150, yaw: 0.45, spacing: 170 },
  head: { distMin: 600, distMax: 1150, yaw: 0.45, spacing: 0 },
  /** 2D track clearance (rails and towers) of the base and along the slam. */
  clearance: 45,
  /** In the water: the drawn seabed must be this far under the surface. */
  maxGround: -8,
  /** The ride loops over most of the sea in front of it, so most tries land on it. */
  attempts: 40,
} as const

/**
 * On a narrow view (`isNarrow`, an upright phone, #2287) an arm must also still stand within `aim` of the
 * view's half-width once the rider is `ahead` further on: an arm to the side of the rails slides out of a narrow view as
 * the rider nears it. One that leaves the view anyway goes down, to come up again ahead.
 */
export const NARROW = { aim: 0.6, ahead: 350 } as const

export interface TentacleFrame {
  /** 0 under water … 1 fully out (slightly past 1 during the eruption). */
  emerge: number
  /** Total bend at the tip, radians from vertical, towards `out`. */
  bend: number
  yaw: number
}

export const SLAM_IMPACT_S = KRAKEN_TENTACLE.windupS + KRAKEN_TENTACLE.strikeS

/**
 * The Kraken's move after dark (#2948): an arm is lit, and a target, only as it rises and as it winds back to slam. The next
 * lights before a slam lands, late enough that three hits a second beat every one.
 */
export const KRAKEN_NIGHT = { label: 'Follow the Glow!', chargeS: 1.5, apartS: 1.3 } as const

/** An arm of the Kraken as his night's turns read it. */
export interface Striker {
  tau: number
  sinkAt: number
  /** Its `tau` when it last lit; -Infinity when it hasn't since it rose. */
  litAt: number
}

/** Segment k's base (u, y) and angle from vertical (theta); index `segments` is the tip. */
export interface Chain {
  u: Float32Array
  y: Float32Array
  theta: Float32Array
}

export function createChain(segments = KRAKEN_TENTACLE.segments): Chain {
  return { u: new Float32Array(segments + 1), y: new Float32Array(segments + 1), theta: new Float32Array(segments + 1) }
}

export interface Spot {
  x: number
  z: number
  /** Unit horizontal direction away from the rider: slams fall this way, the sucker side faces back. */
  outX: number
  outZ: number
}

export interface SpotInput {
  index: TrackIndex
  groundFn: HeightFunction
  camera: Vec3
  forwardX: number
  forwardZ: number
  rng: Rng
  kind: 'tentacle' | 'head'
  /** Tangent of half a narrow view's horizontal angle; Infinity on a wide one, which every spot stays in (`NARROW`). */
  viewHalf: number
  taken: readonly Spot[]
  avoid: readonly { x: number; z: number; r: number }[]
}

export interface HeadFrame {
  emerge: number
  y: number
}

/**
 * Dragged Under (#1376): the track's `dragUnder` stretch, from where its rails meet the sea, along
 * `dir` (unit, horizontal) for `length`. The grip, the head's lead and the eye's opening are measured along it from the rider.
 */
export interface DragSpan {
  x: number
  z: number
  dirX: number
  dirZ: number
  length: number
}

/**
 * Two tentacles grip the rails `side` either side of where they meet the sea (the second `stagger` further on), timed on
 * how far past it the rider is: up, wrapped over the rails (the arch's top over them, the tip in the sea beyond), held,
 * then hauled under with them.
 */
export const GRIP = {
  side: 110,
  stagger: 80,
  riseFrom: -260,
  riseTo: -140,
  haulFrom: -20,
  haulTo: 160,
  wrap: 3.4,
  haul: 4.2,
} as const

/**
 * An arm stands lower in the water while its pad would stand high in the rider's view (#2031): on the run in to the
 * Maelstrom the rider rides low and looks down at the sea, and a pad at its full `top` over the water sat above the aim.
 * It sinks until the pad is `ndc` up the view (NDC y, under the review's central 0.6), by at most `maxDrop` of `top`,
 * moving `rate` arm lengths a second.
 */
export const PAD_LOW = {
  top: KRAKEN_TENTACLE.segLen * (KRAKEN_TENTACLE.padSegment + 0.55),
  ndc: 0.5,
  maxDrop: 0.5,
  rate: 0.75,
} as const

/**
 * The head over the run: its eye `lead` ahead of the rider along the span at `eyeY` (just under the surface, over the
 * rider's eye), the head tipped `tilt` face down, once the rider is within `reach` of the sea's edge; the eye opens `openS` then shuts `shutS`, round and round, while the
 * rider is under.
 */
export const UNDER = { reach: 400, lead: 200, side: 60, eyeY: -4, tilt: 0.9, openS: 2.6, shutS: 0.4 } as const

/**
 * The head surfacing as the rider climbs out of the drag (#2075): from `from` before the span's end (the rider's distance
 * along it) to `to` past it, it tips back up to its surface pose (no tilt, its centre at the sea) and side-steps out to `side`
 * left of the run (away from the finale's turn), off the rails' line, its eye still `UNDER.lead` ahead of the rider. From the sea a sinking head is
 * cut off by the surface (a dark disc), so its fall has to be seen from above it. `follow` past the end it stops keeping
 * pace and fights on where it stands, the surface way.
 */
export const SURFACE = { from: -20, to: 60, side: 250, follow: 120 } as const

/**
 * The beaten head's fall by the run's surfacing stretch (#2287): it drops back from the rider at `rate` units a second as far
 * as `along` the span (short of the shore), and in from `SURFACE.side` to the rails' line as it sinks, so the last of it
 * goes under ahead of the rider, in view on a phone too.
 */
export const FALL = { along: 475, rate: 120 } as const

/** A limp arm beside the beaten head: `side` to the rider's right of it, `front` toward them, drooping to their right (`lean` 1) or left (-1). */
export interface LimpArm {
  side: number
  front: number
  lean: 1 | -1
}

/**
 * The beaten Kraken (#3207): it rolls `roll` radians onto its back over `rollS`, so its crossed-out eye rides on top and
 * goes under last. Its `wide` arms come up either side of it over `riseS` and droop from `bendFrom` to `bendTo` over
 * `droopS`; a narrow view cuts off its left, so there both come up on its right, one drooping back over the rails. To a rider still under the sea
 * the surface hides all that: the head stays tipped `sunkTilt` down, its eye under water, and the arms hang `wetEmerge` up,
 * until the rider comes up through it, from `dryFrom` to `dryTo` over the sea.
 */
export const BEATEN: {
  roll: number, rollS: number, sunkTilt: number, dryFrom: number, dryTo: number, wetEmerge: number, riseS: number, bendFrom: number, bendTo: number, droopS: number
  wide: readonly LimpArm[], narrow: readonly LimpArm[]
} = {
  roll: 0.9, rollS: 0.7, sunkTilt: 0.5, dryFrom: -8, dryTo: 4, wetEmerge: 0.5, riseS: 0.45, bendFrom: -0.4, bendTo: 1.9, droopS: 1.8,
  wide: [{ side: 200, front: 60, lean: 1 }, { side: -200, front: 60, lean: -1 }],
  narrow: [{ side: 105, front: 110, lean: 1 }, { side: 190, front: 0, lean: -1 }],
}

/**
 * The freed whale's ram (#1486, Free the Whale #1380), timed on the same clock as the eye: it sets off `chargeS` before
 * `at`, from `fromSide` out to the side of the eye and `fromBelow` under it, and hits the head's face `hitSide` beside
 * the eye and `hitFront` toward the rider (on the face, in front of the head's bulk) at `hitY` at `at`; the stagger holds the eye open `holdS` (its cycle paused), and the whale backs off and sinks `sinkBy`
 * over `leaveS`. `at` falls in the eye's first open stretch, so a freed run's eye stays open `UNDER.openS + holdS` before
 * it first shuts. `length` is the whale's, bigger than the netted one's 80 so it reads against the 460-wide head.
 */
export const RAM = { at: 1.6, chargeS: 1.2, holdS: 2, leaveS: 2.4, length: 130, fromSide: 320, fromBelow: 12, sinkBy: 8, hitSide: 90, hitFront: 40, hitY: -10 } as const

/** The ram's frame: hidden, or `reach` along its path from the deep (0) to the head (1), `sink` (0–1) down as it leaves. */
export interface RamFrame {
  show: boolean
  reach: number
  sink: number
}

/**
 * The track's Dragged Under span (`ArcTable.dragUnder`, from `TrackParams.dragUnder`): from where its rails meet the sea to
 * where they leave it; null when the track has none (the fight runs on the surface).
 */
export function dragSpan(table: ArcTable): DragSpan | null {
  if (!table.dragUnder) return null
  let from = table.dragUnder.from
  while (from < table.count && table.y[from] >= WATER_Y) from++
  let to = from
  while (to + 1 < table.count && table.y[to + 1] < WATER_Y) to++
  if (from >= table.count || to === from) return null
  const dx = table.x[to] - table.x[from]
  const dz = table.z[to] - table.z[from]
  const length = Math.hypot(dx, dz)
  return { x: table.x[from], z: table.z[from], dirX: dx / length, dirZ: dz / length, length }
}
