/**
 * Level 8's rope bridge at run time (#1417): written by `RopeBridge.tsx` (the cut, the window closing) and by the temple
 * spiders crossing it (`boarded`), read by both. Game seconds (`core/gameClock.ts`), -1 until it happens; `RopeBridge`
 * resets it each run.
 */
export const BRIDGE = {
  /** A rider is on the deck: the ropes are a target only then, so the model player never drops an empty bridge. */
  boarded: false,
  cuts: 0,
  cutAt: -1,
  /** The cut's window closed with the bridge still up: the pack hurries off the near end. */
  closedAt: -1,
}
