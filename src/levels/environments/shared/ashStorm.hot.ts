/** When lightning lights the sky dome of a dusk with a `storm` (level 5's ash cloud, #2620), on level time so every run sees the same strikes. */
export const ASH_STORM = {
  /** Level seconds between strikes, each up to `jitter` late: never under `every - jitter` apart, so it can't strobe. */
  every: 3.7,
  jitter: 0.8,
  rise: 0.1,
  fade: 0.8,
  /** How far off the rider's heading a strike lands, radians to either side. */
  spread: 0.32,
} as const

/** Strike `n`'s own fixed number in [0, 1). */
export function strikeRoll(n: number): number {
  const s = Math.sin(n * 12.9898) * 43758.5453
  return s - Math.floor(s)
}

/** The strike whose slot level second `t` is in. */
export function strikeIndex(t: number): number {
  return Math.floor(t / ASH_STORM.every)
}

/** How bright that strike is at level second `t`: 0 before it lands and once it has faded, 1 at its peak. */
export function strikeLight(t: number): number {
  const n = strikeIndex(t)
  const since = t - n * ASH_STORM.every - ASH_STORM.jitter * strikeRoll(n)
  if (since <= 0) return 0
  if (since < ASH_STORM.rise) return since / ASH_STORM.rise
  const left = Math.max(1 - (since - ASH_STORM.rise) / ASH_STORM.fade, 0)
  return left * left
}
