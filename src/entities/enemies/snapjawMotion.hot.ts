import type { SlipAway } from './slipAway.hot'

/** A snapjaw's pose (#1179): how far it has reared up, its sway, its jaws' opening and its lunge on a snap. */
export interface SnapjawPose {
  /** 0 under the undergrowth, 1 reared up. */
  rise: number
  /** Radians the stalk leans, side to side. */
  sway: number
  /** Radians each jaw stands open from shut. */
  jaw: number
  /** 0 to 1: the head thrown forward as it snaps. */
  lunge: number
}

export const SNAPJAW = {
  /** Seconds it takes to rear up out of the undergrowth. */
  riseS: 0.9,
  /** Seconds from one snap to the next. */
  cycle: 1.8,
  /** Seconds of each cycle the jaws are slamming shut and opening again. */
  snapS: 0.35,
  /** Jaws wide open, radians each. */
  open: 0.55,
  swayHz: 0.6,
  sway: 0.12,
} as const

/** It sinks back into the undergrowth 4 s after the rider first sees it, if not shot (#1059's escape rule). */
export const SNAPJAW_SINK: SlipAway = { near: 1300, seenCos: 0.7, linger: 4, goS: 0.7, distance: 110 }

export function newSnapjawPose(): SnapjawPose {
  // eslint-disable-next-line sc/no-hot-path-alloc -- once per plant, at mount
  return { rise: 0, sway: 0, jaw: SNAPJAW.open, lunge: 0 }
}

/** Its pose `t` seconds after it starts rearing up, `phase` its own offset in the snap cycle. */
export function snapjawPose(t: number, phase: number, out: SnapjawPose): SnapjawPose {
  const r = Math.min(1, Math.max(0, t / SNAPJAW.riseS))
  // Overshoots a little, then settles: it rears, not slides.
  out.rise = r >= 1 ? 1 : 1 - (1 - r) ** 3 * Math.cos(r * 4)
  out.sway = Math.sin((t + phase) * SNAPJAW.swayHz * Math.PI * 2) * SNAPJAW.sway
  // The snap: shut fast in the first third of `snapS`, open again over the rest.
  const c = (((t + phase) % SNAPJAW.cycle) + SNAPJAW.cycle) % SNAPJAW.cycle
  const s = c / SNAPJAW.snapS
  const shut = s >= 1 ? 0 : s < 1 / 3 ? s * 3 : 1 - (s - 1 / 3) * 1.5
  out.jaw = SNAPJAW.open * (1 - shut) * r
  out.lunge = shut
  return out
}
