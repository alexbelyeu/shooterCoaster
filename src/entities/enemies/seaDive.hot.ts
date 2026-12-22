import type { EnemyType } from '@/types/level'

/**
 * Level 3's sea creatures don't wait to be shot (#1059): once the rider has seen one (`riderSight.ts`, inside `seenCos` and
 * `near`), it stays `stay` seconds, then dives under in `diveS` and is gone, unscored. A miss is a lost score, so the rider
 * tracks from one to the next instead of clearing a queue. When the Kraken falls, all still up dive at once (#1466), so
 * the run's boss win (`bossWin.ts`) isn't held up by creatures the rider never met.
 */
export const SEA_DIVE = {
  stay: { jellyfish: 4, shark: 4.5, flyingFish: 4.5 } as Partial<Record<EnemyType, number>>,
  diveS: 0.8,
  /** How near the rider must be to count as seen: a shark from as far as it reads, so one far down the tunnel dives before it stacks up there (#1186). */
  near: { jellyfish: 1100, shark: 2000, flyingFish: 1100 } as Partial<Record<EnemyType, number>>,
  /** How far it sinks over the dive: under the surface, out of the rider's sight. */
  depth: 45,
  /** Cosine off the rider's look that counts as seen (~50°, inside a 16:9 frame's width). */
  seenCos: 0.64,
} as const

/**
 * Its dive `seen` game seconds after the rider first saw it (negative: not yet): 0 while unseen or staying, rising through 1
 * as it goes under (1 or more: gone).
 */
export function diveProgress(seen: number, stay: number): number {
  return seen < 0 ? 0 : Math.max(0, (seen - stay) / SEA_DIVE.diveS)
}

/**
 * Its height while diving: `surfaceY` (where it would bob) sunk by `sunk` dives' depth, but never above `y`, where it is now.
 * A creature still rising, or hit and rising again mid-dive (#1374's charged jellies), holds there until the dive's line
 * passes under it, then sinks with it: it never jumps up to start a dive.
 */
export function divingY(y: number, surfaceY: number, sunk: number): number {
  return Math.min(y, surfaceY - sunk * SEA_DIVE.depth)
}

/** When the boss falls at game second `time`, the `seenAt` that starts the dive then: unchanged for one already diving. */
export function fleeSeenAt(seenAt: number, time: number, stay: number): number {
  return Math.min(seenAt < 0 ? time : seenAt, time - stay)
}

/**
 * Where a shark swims (#2171): at the surface (`surfaceY`) while the rider is above the sea, down at the rider's eye
 * (`eyeY`) while the car runs the glass tunnel under it. A shark at the surface then stood behind the sea's underside, and
 * the tunnel's shoals were never shootable (the 21 Dec review: hidden 7-10 from 15 s to 18 s). `y` eases there at
 * `SWIM_DEPTH_RATE` a second, so a shark glides down as the car splashes in and back up as it climbs out.
 */
export const SWIM_DEPTH_RATE = 1.5

export function swimDepthY(y: number, eyeY: number, surfaceY: number, waterY: number, delta: number): number {
  const target = eyeY < waterY ? eyeY : surfaceY
  return y + (target - y) * Math.min(1, delta * SWIM_DEPTH_RATE)
}
