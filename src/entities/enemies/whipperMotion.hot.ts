/**
 * A whipper (#1391, belay duty): the climber peels off, drops about a body length onto their rope, swings out on it and
 * settles hanging. Pure, per frame, no allocations: offsets from where they let go, in wall terms (`up`, `right`, `out`).
 */
export const WHIPPER = {
  /** World units from the anchor (their last clip) to their harness once the rope is tight. */
  rope: 60,
  /** How far they drop before it bites: about a body length. */
  fall: 45,
  fallS: 0.4,
  /** The swing: from `swing` radians, `rate` rad/s, dying away over `damp` s. */
  swing: 0.55,
  rate: 4.2,
  damp: 1.3,
  /** The rope draws them this far off the wall as it bites. */
  out: 8,
  /** Seconds from peeling off until they are lowered off the wall and leave it: the swing has died away by then. */
  leaveS: 4.5,
} as const

/** `t` s after they peel off, they have been lowered off: the climber leaves the wall (its wave's bystander is gone). */
export function whipperOver(t: number): boolean {
  return t >= WHIPPER.leaveS
}

export interface WhipperPose {
  /** Offsets from where they let go, world units. */
  up: number
  right: number
  out: number
  /** The swing's angle, radians (positive towards `right`). */
  angle: number
  /** Rope from the harness up to the anchor, world units. */
  rope: number
}

export function newWhipperPose(): WhipperPose {
  // eslint-disable-next-line sc/no-hot-path-alloc -- once per climber, at mount
  return { up: 0, right: 0, out: 0, angle: 0, rope: WHIPPER.rope - WHIPPER.fall }
}

/** `t` s after they peel off. */
export function whipperPose(t: number, out: WhipperPose): WhipperPose {
  const anchor = WHIPPER.rope - WHIPPER.fall
  if (t < WHIPPER.fallS) {
    const f = Math.max(0, t) / WHIPPER.fallS
    out.up = -WHIPPER.fall * f * f
    out.right = 0
    out.out = 0
    out.angle = 0
    out.rope = anchor - out.up
    return out
  }
  const s = t - WHIPPER.fallS
  const angle = WHIPPER.swing * Math.exp(-s / WHIPPER.damp) * Math.sin(WHIPPER.rate * s)
  out.angle = angle
  out.up = anchor - WHIPPER.rope * Math.cos(angle)
  out.right = WHIPPER.rope * Math.sin(angle)
  out.out = WHIPPER.out * (1 - Math.exp(-4 * s))
  out.rope = WHIPPER.rope
  return out
}
