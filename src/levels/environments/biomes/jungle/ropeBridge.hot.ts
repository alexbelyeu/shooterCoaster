import { ropesOpen } from './ropeBridge'

/** Level 8's rope bridge at run time (#1417), shared by `RopeBridge.tsx` and its riders: game seconds, -1 until it happens. */
export const BRIDGE = {
  /** Riders on the deck now: the ropes are a target only while one is, so no shot drops an empty bridge. */
  aboard: 0,
  cuts: 0,
  cutAt: -1,
  /** The cut's window closed with the bridge still up: the pack hurries off the near end. */
  closedAt: -1,
}

/** Where a rider is: not yet on the deck, on it, or off it for good (shot, fallen, got away or unmounted). */
export interface Rider {
  deck: 'waiting' | 'on' | 'off'
}

/** A rider steps onto the deck: once, the first frame it shows. */
export function board(rider: Rider): void {
  if (rider.deck !== 'waiting') return
  rider.deck = 'on'
  BRIDGE.aboard += 1
}

/**
 * A rider on the deck leaves it for good; a second call changes nothing, and nor does one before it boards (StrictMode's
 * rehearsed unmount runs the rider's cleanup before its first frame).
 */
export function leave(rider: Rider): void {
  if (rider.deck !== 'on') return
  rider.deck = 'off'
  BRIDGE.aboard -= 1
}

/** The ropes are a target: a rider aboard, the bridge still up and the cut's window open at track fraction `progress` (`ropesOpen`). */
export function ropesArmed(progress: number, closeT: number): boolean {
  return BRIDGE.aboard > 0 && BRIDGE.cutAt < 0 && ropesOpen(progress, closeT)
}
