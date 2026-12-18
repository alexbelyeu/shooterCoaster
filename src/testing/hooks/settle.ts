/** A commit barrier: resolves once React has committed every update already queued in the canvas, effects included. */
import { defineHook } from './defineHook'
import { settler } from './shared'

declare module '../e2eHook' {
  interface SCTestApi {
    /**
     * Resolves after the canvas's next commit and its effects (#1938). An enemy whose fly-in ended (or wave arrived) on the
     * last frame before a pause registers as a target a commit later: wait on this before counting what a frozen world holds.
     * Resolves at once with no <E2EFrameProbe> mounted.
     */
    settle: () => Promise<void>
  }
}

export default defineHook({
  install: () => ({
    settle: () =>
      new Promise<void>((resolve) => {
        if (!settler.bump) return resolve()
        settler.waiting.push(resolve)
        settler.bump()
      }),
  }),
})
