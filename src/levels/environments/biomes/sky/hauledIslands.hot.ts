import { smoothstep } from '@/utils/ease'

// What the Kite Fortress hauls about in its fight (#2565), pure: its first gust swings an island over the rails, its
// waterfall across the car; its climb for the rocks drags six more up out of the hole, a pass he fights at the end of;
// then he pulls them on up and the cloud sea shut under the ride. Struck down he lets go of it all (#2947): the clouds spring
// open under him and the pass comes down round the car again. The boss calls each haul, Features and PartingClouds draw it.

/** The game second each haul began, Infinity before it: the island over the rails, the pass, the clouds; last, when he let go. */
export const HAULED = [Infinity, Infinity, Infinity, Infinity]
/** Where on the finale's straight each began: the rider's x. */
const from = [0, 0, 0, 0]
/** The finale's straight runs along +x at this z, the rider's eye at this height (`skyTrack.ts`). */
export const STRAIGHT = { y: 116, z: 960 } as const

export function haul(n: number, x: number, t: number): void {
  if (t >= HAULED[n]) return
  HAULED[n] = t
  from[n] = x
}

export function resetHauls(): void {
  HAULED.fill(Infinity)
}

/**
 * The hauled islands: `[haul, ahead, aside, turf over the eye, radius, height as a share of an island's]`. The first pours
 * its fall off its near edge; the fifth comes up close enough on the left to fill that side of an upright phone (#2735), clear
 * of his core; the last two, the pass's far end behind him, are its walls.
 */
export const HAULED_ISLES = [
  [0, 200, 0, 165, 330, 0.35],
  [1, 250, 265, 130, 150, 1.6],
  [1, 250, -265, 110, 150, 1.6],
  [1, 600, 385, 190, 240, 1.6],
  [1, 560, -380, 330, 300, 1.9],
  [1, 1500, 560, 400, 330, 2],
  [1, 1500, -560, 330, 330, 2],
] as const
/** Each haul's islands come from this far ahead and above, and go this far as the next begins. */
const PATHS = [[1500, 150, -900, 200], [200, -900, 0, 1600]] as const
const HAUL_S = 1.3
/** Let go, each island comes down this long after the one before it, seconds. */
const LET_GO_GAP = 0.05

/** How far haul `n` has come at game second `t`, 0 to 1. */
export const hauled = (n: number, t: number) => smoothstep((t - HAULED[n]) / HAUL_S)

/** Island `i` at `t`, its turf's middle, into `out`. */
export function hauledAt<T extends { x: number; y: number; z: number }>(out: T, i: number, t: number): T {
  const [n, ahead, aside, up] = HAULED_ISLES[i]
  const [inX, inY, outX, outY] = PATHS[n]
  const coming = 1 - hauled(n, t)
  const going = hauled(n + 1, t)
  // Let go, the pass comes down again beside where the car is by then
  const back = n ? hauled(3, t - LET_GO_GAP * i) : 0
  out.x = from[n] + (from[3] - from[n]) * back + ahead + inX * coming + outX * going
  out.y = STRAIGHT.y + up + inY * coming + outY * going * (1 - back)
  out.z = STRAIGHT.z + aside
  return out
}
