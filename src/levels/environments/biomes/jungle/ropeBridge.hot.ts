/** Level 8's rope bridge at run time (#1417), shared by `RopeBridge.tsx` and its riders: game seconds, -1 until it happens. */
export const BRIDGE = {
  /** A rider is on the deck: the ropes are a target only then, so the model player never drops an empty bridge. */
  boarded: false,
  cuts: 0,
  cutAt: -1,
  /** The cut's window closed with the bridge still up: the pack hurries off the near end. */
  closedAt: -1,
}
