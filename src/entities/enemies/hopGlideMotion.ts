/**
 * The spotted lanternfly's life on a wall (#516), in wall coordinates: `u` across, `v` up and `off` out from the face,
 * world units. It glides in and lands, then sits and crawls a little, hops off and glides in a short arc to another
 * spot, wings open on every hop, folded on landing and flicked open once each sit; its hops loop, so it never runs out. Pure, on game time.
 * The spawner reads `HOP` on every level, so the route (`hopRoute.ts`, built once at mount) and the pose each frame
 * (`hopGlideMotion.hot.ts`) load only with the gym.
 */
export const HOP = {
  /** Its belly off the face while it sits. */
  standoff: 1,
  /** Keeps its spots this far inside the wall's edges. */
  margin: 40,
  /** A hop's length (world units) and how far its glide bows out from the wall per unit of it. */
  distMin: 75,
  distSpan: 110,
  bow: 0.3,
  bowMin: 20,
  /** A hop takes `hopBase` + its length / `hopSpeed` seconds. */
  hopBase: 0.4,
  hopSpeed: 420,
  /** Seconds sat between hops; the first, after its arrival, is at least `sitMin`. */
  sitMin: 1.2,
  sitSpan: 1.6,
  /** How far it crawls while it sits, mostly up the wall. */
  crawl: 15,
  crawlSpread: 0.7,
  /** The arrival glide: from this far out and up, onto its first spot. */
  arrive: 0.9,
  arriveOut: 150,
  arriveUp: 85,
  /** Shares of a glide over which the wings open and fold. */
  open: 0.15,
  fold: 0.2,
  /** One wing flick each sit, so the red shows between hops too (#665): `flashAt` s after landing, `flashFor` s long, to `flashOpen`. */
  flashAt: 0.25,
  flashFor: 0.7,
  flashOpen: 0.6,
  /** Hops before the route repeats (its last hop returns to its first spot). */
  hops: 16,
  /** Seconds to turn to a new heading. */
  turn: 0.3,
  /** One shot within `startleRadius` of it (#928) startles it: its clock runs `startleRate` times faster to the end of its sit, and it takes off. */
  startleRadius: 160,
  startleRate: 8,
  /** Grounded by level 6's sprinklers (#1475): it crawls a loop this wide (radius) at this many units a second. */
  rainRadius: 28,
  rainSpeed: 9,
} as const

export interface HopRoute {
  /** Where it lands before each sit; the route loops back to the first. */
  u: number[]
  v: number[]
  /** Where each sit's crawl ends, the next hop's take-off. */
  cu: number[]
  cv: number[]
  sit: number[]
  hop: number[]
  /** Seconds of one loop of sits and hops, after the arrival. */
  loop: number
}

export type HopPhase = 'arrive' | 'sit' | 'hop'

export interface HopPose {
  u: number
  v: number
  off: number
  /** Radians in the wall's plane, 0 head up the wall, + turned towards -u (counter-clockwise seen from the front). */
  heading: number
  /** 0 folded (the spotted wedge) to 1 open (the red hindwings). */
  wings: number
  phase: HopPhase
}
