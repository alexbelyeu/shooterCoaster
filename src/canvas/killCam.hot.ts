/**
 * The kill-cam's ring (#1309), the per-frame half: which frame to keep and where it goes. Pure and allocation-free;
 * the ring is made on `boss:spawn` (`createRing` in `killCam.ts`) and read into a clip once the boss is down.
 */

import type { GamePhase } from '@/types/game'
import { isInRun } from '@/store/startPhase'

export interface KillCamRing {
  /** Each slot's frame on the capture clock (seconds of play). */
  readonly stamps: Float64Array
  /** The slot the next frame goes in. */
  head: number
  /** Slots holding a frame, at most the capacity. */
  count: number
  /** The capture clock when the boss fell; -1 while it is still up. */
  killAt: number
}

/** A frame a little early still counts as due: at 60 fps every other frame lands 33.4 ms apart, not 33.3. */
const SAMPLE_SLACK = 0.9

/** Whether the frame at `now` is kept: the first one always, then one every `interval` seconds at most. */
export function sampleDue(ring: KillCamRing, now: number, interval: number): boolean {
  if (ring.count === 0) return true
  const cap = ring.stamps.length
  return now - ring.stamps[(ring.head + cap - 1) % cap] >= interval * SAMPLE_SLACK
}

/** Takes the next slot for a frame at `now`, overwriting the oldest once the ring is full; returns the slot. */
export function pushFrame(ring: KillCamRing, now: number): number {
  const slot = ring.head
  ring.stamps[slot] = now
  ring.head = (slot + 1) % ring.stamps.length
  ring.count = Math.min(ring.count + 1, ring.stamps.length)
  return slot
}

/** The boss is down and `after` seconds have been kept since. */
export function windowDone(ring: KillCamRing, now: number, after: number): boolean {
  return ring.killAt >= 0 && now - ring.killAt >= after
}

/**
 * What the ring does this frame: `keep` capturing; `clip` its window round the kill (the window is over, or the run
 * reached the results inside it); `drop` it, the run over with no kill to show (the timer ran out or the player quit
 * with the boss up, #1324), so its canvases don't sit through the results, the title and level select.
 */
export function ringFate(ring: KillCamRing, now: number, after: number, phase: GamePhase): 'keep' | 'clip' | 'drop' {
  if (windowDone(ring, now, after)) return 'clip'
  if (isInRun(phase)) return 'keep'
  return ring.killAt >= 0 && phase === 'results' ? 'clip' : 'drop'
}
