// The sky manta's motion (#1344, `SkyManta.tsx`), pure and per frame: a slow wide loop under the track with a wing ripple,
// rearing up at the car on its tell, then sinking back into the hole in the clouds. Times are game seconds.

/** The loop round where it rose to: its radius (world units), radians a second, its bob, and how far it banks into it. */
export const GLIDE = { radius: 140, rate: 0.35, bob: 12, bank: 0.4 } as const

/** The wing beat: beats a second (×2π), the inner wing's and the tip's swing (radians), the tip lagging by `lag` so it ripples. */
export const RIPPLE = { rate: 0.55, inner: 0.24, tip: 0.42, lag: 1.1 } as const

/** The tell: every `period` it rears up at the car for `show`, turning to it, nose up `pitch` so its gold belly faces it, `climb` higher. */
export const TELL = { period: 4.2, show: 1.6, pitch: 1.25, climb: 45 } as const

/** How far it leans its back toward the car while it glides (share of the turn that would face it square on). */
export const LEAN = 0.6

/** Its wings snapped down as it is shot (the shudder that starts its fold). */
export const SHUDDER = { inner: -0.75, tip: -0.9 } as const

/** How far into its tell it is: 0 gliding, rising smoothly to 1 at the middle of the rear and back. */
export function tellAt(time: number, phase: number): number {
  const s = (((time + phase * TELL.period) % TELL.period) + TELL.period) % TELL.period
  return s < TELL.show ? 0.5 - 0.5 * Math.cos((2 * Math.PI * s) / TELL.show) : 0
}

/** The inner wing's and the tip's swing at `time` (radians, + = up), into `out`. */
export function wingBeat(time: number, phase: number, out: { inner: number; tip: number }): { inner: number; tip: number } {
  const a = 2 * Math.PI * RIPPLE.rate * time + phase
  out.inner = RIPPLE.inner * Math.sin(a)
  out.tip = RIPPLE.tip * Math.sin(a - RIPPLE.lag)
  return out
}

/** The angle from `from` to `to` (radians) turned `k` of the short way round. */
export function turnToward(from: number, to: number, k: number): number {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from))
  return from + d * k
}
