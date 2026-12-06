/**
 * The catch's climber (#1393), pure, per frame, no allocations: how far they have dropped down the wall, how far out from
 * it they swing and whether they hang upside down, from the seconds since they peeled off and since the rope bit. The
 * rules (window, stages, site) are in `theCatch.ts`.
 */
import { CATCH } from './theCatch'

/** Peeling off: a slow toy fall, `rate` world units a second once it gets going, easing in over its first moments. */
export const FALL = { rate: 70, ease: 0.3 } as const
/** The auto-belay's lower, world units a second: slow, to the mats. */
export const LOWER = { speed: 90 } as const
/**
 * Caught: the rope bites where they are (at least `rope` under the quickdraw), they bounce on it, swing `out` from the wall over the car and turn upside
 * down over `flipS` (like the rider at the top of the roll), then hang `hangS` before the lower takes them down.
 */
export const HANG = { rope: 30, bounce: 12, bounceRate: 9, bounceDamp: 0.45, settle: 8, out: 45, outS: 0.4, flipS: 0.5, hangS: 3 } as const

export interface CatchPose {
  /** World units down the wall from their start. */
  drop: number
  /** World units out from the wall's face (toward the car). */
  out: number
  /** Turn about the wall's right, radians: 0 upright, π head down. */
  flip: number
  /** Where the rope runs up to, world units down the wall from their start: the anchor over them, or the quickdraw. */
  ropeFrom: number
  /** The thumbs-up, once caught and turned over. */
  thumbs: boolean
  /** Still on the wall, not yet down on the mats. */
  visible: boolean
}

export function newCatchPose(): CatchPose {
  // eslint-disable-next-line sc/no-hot-path-alloc -- once per mount
  return { drop: 0, out: 0, flip: 0, ropeFrom: -CATCH.anchorAbove, thumbs: false, visible: true }
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (x: number) => {
  const c = clamp01(x)
  return c * c * (3 - 2 * c)
}

/** How far they have fallen `t` s after peeling off, uncaught: slow to start, then `FALL.rate`. */
export function fallDrop(t: number): number {
  const f = Math.max(0, t)
  return (FALL.rate * f * f) / (f + FALL.ease)
}

/** The pose `sinceFall` s after they peel off, caught `caughtAt` s after it (NaN: not caught), `floorDrop` above the mats. */
export function catchPose(sinceFall: number, caughtAt: number, floorDrop: number, out: CatchPose): CatchPose {
  out.out = 0
  out.flip = 0
  out.thumbs = false
  out.ropeFrom = -CATCH.anchorAbove
  if (sinceFall < 0) {
    out.drop = 0
  } else if (!(caughtAt <= sinceFall)) {
    // Falling, then the auto-belay takes the rope and lowers them on from where it took them.
    const window = Math.min(sinceFall, CATCH.windowS)
    out.drop = fallDrop(window) + LOWER.speed * Math.max(0, sinceFall - CATCH.windowS)
  } else {
    const s = sinceFall - caughtAt
    const from = fallDrop(caughtAt)
    const hang = Math.max(from, CATCH.drawBelow + HANG.rope)
    // Onto the rope, a bounce on it dying away.
    const onto = hang + (from - hang) * Math.exp(-s * HANG.settle)
    out.drop = onto + HANG.bounce * Math.exp(-s / HANG.bounceDamp) * Math.sin(HANG.bounceRate * s)
    out.ropeFrom = CATCH.drawBelow
    const lowered = Math.max(0, s - HANG.hangS)
    out.drop += LOWER.speed * lowered
    const over = smooth(s / HANG.flipS) * (1 - smooth(lowered / HANG.flipS))
    out.flip = Math.PI * over
    out.out = HANG.out * smooth(s / HANG.outS) * (1 - smooth(lowered / HANG.flipS))
    out.thumbs = over > 0.9
  }
  out.visible = out.drop < floorDrop
  return out
}
