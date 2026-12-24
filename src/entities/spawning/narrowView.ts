import { TOUCH_ASSIST_RADIUS_PX } from '@/combat/aimAssist'
import { REFERENCE_VIEWPORT_H } from '@/entities/enemies/enemyReadability'
import { BASE_VERTICAL_FOV, fovForAspect } from '@/track/cameraFov.hot'

/** What a narrow screen sees, and how a wave tuned on a wide one is moved for it (#2284). */
export interface NarrowView {
  /** Shares of the sideways offsets to try, negative across the track; the wave as laid out first. */
  squeezes: readonly number[]
  /** Moves along the ride to try (#2303), in shares of the arc between the wave's groups; none first. */
  shifts: readonly number[]
  /** Tangents of half the screen's view, across and up, `FRAME_MARGIN` in. */
  tanAcross: number
  tanUp: number
}

/** Width / height from which a screen sees a wave as it is laid out. */
export const NARROW_BELOW = 4 / 3
const SQUEEZE_STEPS = 3
const FRAME_MARGIN = 0.9
const SHIFTS = [0, -0.5, 0.5]

const tanHalfUp = (aspect: number) => Math.tan((fovForAspect(BASE_VERTICAL_FOV, aspect) * Math.PI) / 360)

/** What a screen of `aspect` sees, `FRAME_MARGIN` in from its edges. */
function frameTans(aspect: number): Pick<NarrowView, 'tanAcross' | 'tanUp'> {
  const tanUp = tanHalfUp(aspect) * FRAME_MARGIN
  return { tanAcross: tanUp * aspect, tanUp }
}

/** What the 16:9 screen the waves are tuned on sees: a narrower one draws a wave in by as much less as it sees across, at most. */
export const WIDE_TANS = frameTans(16 / 9)

/** The narrow view of a screen of `aspect` (width / height); undefined for one wide enough to need none. */
export function narrowView(aspect: number): NarrowView | undefined {
  if (!(aspect > 0) || aspect >= NARROW_BELOW) return undefined
  const tans = frameTans(aspect)
  const least = tans.tanAcross / WIDE_TANS.tanAcross
  const squeezes = Array.from({ length: SQUEEZE_STEPS + 1 }, (_, i) => 1 + ((least - 1) * i) / SQUEEZE_STEPS).flatMap((k) => [k, -k])
  return { squeezes, shifts: SHIFTS, ...tans }
}

/** The index of the highest score; of equals, the first. */
export function bestOf(scores: readonly number[]): number {
  return scores.reduce((best, s, i) => (s > scores[best] + 1e-9 ? i : best), 0)
}

/** A target on screen in one look: the tangents of its angle across and up. */
export interface OnScreen {
  across: number
  up: number
}

/** Seconds between the looks a wave is judged by. */
export const LOOK_EVERY_S = 0.25
/** The ride review's player lands this many hits a second (`PLAYER_HITS_PER_SECOND`, `e2e/pacingMetric.mjs`). */
const HITS_PER_LOOK = 3 * LOOK_EVERY_S
/** The aim-assist circle as a share of half the screen's height, and the most targets in it that are no clump. */
const CLUMP_RADIUS = TOUCH_ASSIST_RADIUS_PX / (REFERENCE_VIEWPORT_H / 2)
const CLUMP_FREE = 3
/** At 1 level 5 has less to shoot; at 3 level 1 clumps and level 3 keeps its gap (#2303). */
const SEEN_WEIGHT = 1.5

/** The most targets within the radius of one of them. */
function largestClump(seen: readonly OnScreen[], radiusSq: number): number {
  let most = 0
  for (const p of seen) {
    let n = 0
    for (const q of seen) if ((p.across - q.across) ** 2 + (p.up - q.up) ** 2 <= radiusSq) n++
    if (n > most) most = n
  }
  return most
}

/**
 * How badly a stretch of ride serves a player who shoots as they go: each run of empty looks by its length squared, each
 * clump by its excess, less the root of what every look sees. `targets`: a row each, its place in every look, null where unseen.
 */
export function stretchCost(targets: readonly (readonly (OnScreen | null)[])[], tanUp: number): number {
  const radiusSq = (CLUMP_RADIUS * tanUp) ** 2
  const left = [...targets]
  const looks = targets[0]?.length ?? 0
  let cost = 0
  let empty = 0
  let hits = 0
  for (let i = 0; i < looks; i++) {
    const seen: OnScreen[] = []
    for (const t of left) {
      const at = t[i]
      if (at) seen.push(at)
    }
    if (!seen.length) {
      cost += 2 * empty++ + 1
      hits = 0
      continue
    }
    empty = 0
    cost -= SEEN_WEIGHT * Math.sqrt(seen.length)
    if (seen.length > CLUMP_FREE) cost += Math.max(0, largestClump(seen, radiusSq) - CLUMP_FREE)
    hits += HITS_PER_LOOK
    if (hits < 1) continue
    hits -= 1
    left.splice(left.findIndex((t) => t[i]), 1)
  }
  return cost
}
