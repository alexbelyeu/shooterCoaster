/** How long the results reveal gets before it counts as stuck, and how many frames: both must have passed. */
export const REVEAL_MS = 30_000
/** The HUD's fade, the mount and the reveal took 7 frames at 3 s a frame, 13 at 1.1 s and 18 at 0.35 s. */
export const REVEAL_FRAMES = 20
/** No frame for this long is a stalled page, however few it has drawn. */
export const REVEAL_STALL_MS = 40_000

/**
 * When the smoke gives up on the results screen (#1203). In seconds alone a slow runner failed a reveal that was on its
 * way: the fewer frames it draws a second, the longer the few it needs take. Both count from the reveal's last step
 * (`state`: the screen mounted, then each stage it shows), so a screen that came late has its time too (#3069).
 * `now`: ms, at the end of the level.
 */
export function createRevealWait({ frames, now }) {
  let last = { frames, at: now }
  let step = { state: undefined, frames, at: now }
  return {
    /** Feed the latest poll; true once the reveal has had its time and its frames, or the page draws no more. */
    over(drawn, t, state) {
      if (state !== step.state) step = { state, frames: drawn, at: t }
      if (drawn !== last.frames) last = { frames: drawn, at: t }
      return t - last.at >= REVEAL_STALL_MS || (t - step.at >= REVEAL_MS && drawn - step.frames >= REVEAL_FRAMES)
    },
  }
}
