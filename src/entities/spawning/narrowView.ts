import { BASE_VERTICAL_FOV, fovForAspect } from '@/track/cameraFov.hot'

/** What a narrow screen sees, and how far a wave's sideways offsets, tuned on a wide one, are drawn in for it (#2284). */
export interface NarrowView {
  /** Shares of the sideways offsets to try, negative across the track; the wave as laid out first. */
  squeezes: readonly number[]
  /** Tangents of half the screen's view, across and up, `FRAME_MARGIN` in. */
  tanAcross: number
  tanUp: number
}

/** Width / height from which a screen sees a wave as it is laid out. */
export const NARROW_BELOW = 4 / 3
/** The screen the waves are tuned on: a narrower one draws a wave in by as much less as it sees across, at most. */
const TUNED_ASPECT = 16 / 9
const SQUEEZE_STEPS = 3
const FRAME_MARGIN = 0.9

const tanHalfUp = (aspect: number) => Math.tan((fovForAspect(BASE_VERTICAL_FOV, aspect) * Math.PI) / 360)

/** The narrow view of a screen of `aspect` (width / height); undefined for one wide enough to need none. */
export function narrowView(aspect: number): NarrowView | undefined {
  if (!(aspect > 0) || aspect >= NARROW_BELOW) return undefined
  const across = tanHalfUp(aspect) * aspect
  const least = across / (tanHalfUp(TUNED_ASPECT) * TUNED_ASPECT)
  const squeezes = Array.from({ length: SQUEEZE_STEPS + 1 }, (_, i) => 1 + ((least - 1) * i) / SQUEEZE_STEPS).flatMap((k) => [k, -k])
  return { squeezes, tanAcross: across * FRAME_MARGIN, tanUp: tanHalfUp(aspect) * FRAME_MARGIN }
}

/** The index of the highest score; of equals, the first. */
export function bestOf(scores: readonly number[]): number {
  return scores.reduce((best, s, i) => (s > scores[best] + 1e-9 ? i : best), 0)
}

/** A wave's worth given how many of it each look sees: the root, so another in an empty look counts most. */
export function inViewScore(seenPerLook: readonly number[]): number {
  return seenPerLook.reduce((sum, n) => sum + Math.sqrt(n), 0)
}
