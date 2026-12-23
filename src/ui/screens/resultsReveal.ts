/** The results reveal's stages, and when each is due in ms from the reveal's start. */
export const STAGE = { title: 0, count: 1, star: 2, stats: 5, done: 6 } as const
export const STAGE_AT_MS = [0, 350, 1700, 2050, 2400, 2800, 3500]

/**
 * The stage a timer set in `stage` moves to at `elapsedMs`: the next one, or the last already due when the timer came
 * late. Every stage's render takes ~3 frames, which at ~1 s a frame stretched a one-at-a-time reveal to ~25 s (#1203).
 */
export function stageDue(stage: number, elapsedMs: number): number {
  return Math.max(Math.min(stage + 1, STAGE.done), STAGE_AT_MS.filter((at) => at <= elapsedMs).length - 1)
}
