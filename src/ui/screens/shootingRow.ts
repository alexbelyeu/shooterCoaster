/** The loading screen's row of targets (#2733): where each one is. Its size and lap are handed to the CSS in `global.css` (`.loading-row`). */

export type TargetKind = 'duck' | 'star'
export const ROW: readonly TargetKind[] = ['duck', 'star', 'duck', 'star']
export const TARGET_PX = 42
export const LAP_MS = 10_000
/** A tap this far outside a target still tips it: a thumb is wider than the paint. */
const REACH_PX = 10

/** How far round its lap target `i` starts, 0-1: the row fills the rail from its first frame, evenly. */
export const lapStart = (i: number): number => (i + 0.5) / ROW.length

/**
 * The target under `x` (px from the rail's left end) after `laps` laps, or -1. A target enters from just off the left
 * end and leaves off the right one, so a lap is the rail's `width` and one target.
 */
export function targetAt(x: number, laps: number, width: number): number {
  let best = -1
  let nearest = TARGET_PX / 2 + REACH_PX
  for (let i = 0; i < ROW.length; i++) {
    const centre = ((laps + lapStart(i)) % 1) * (width + TARGET_PX) - TARGET_PX / 2
    const off = Math.abs(x - centre)
    if (off <= nearest) {
      nearest = off
      best = i
    }
  }
  return best
}
