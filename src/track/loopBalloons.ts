/** The balloons hung round the inside of a vertical loop (#2557, `EnemyWave.loop`), pure: where each hangs on the track. */
import type { Vec3 } from '@/utils/vec3'
import type { LoopLeg } from '@/types/level'
import type { ArcTable } from './arcLength'
import { tableFrame, type TubeSlot } from './mirrorMaze'

/** Drawn at this share of a balloon's size × `trackScale`: big from a few metres off, small enough to pass between. */
export const LOOP_BALLOON_SCALE = 0.18

/** Where they hang, × `trackScale`: out from the rails' centre, and up from the rails: low, as the rails ahead climb the view and what hangs higher is out of its top. */
const HANG = { out: [12.5, 18], up: [-3, 9] } as const
/**
 * The shares of the loop each leg's hang round: the way up's clear of its foot, where the ways in and out run side by side,
 * the way down's (hung once the car is up there) back to it, and the way out's on past it into the bend.
 */
const HUNG = { up: { from: 0.14, to: 0.5 }, down: { from: 0.54, to: 0.96 }, out: { from: 0.98, to: 1.48 } } as const

/** Arc distances the next loop ahead of `rider` runs between (the last one once past them all): twice its upside-down half. */
export function loopSpan(table: ArcTable, rider: number): { fromS: number; toS: number } {
  const { ups, s, count } = table
  let span: { fromS: number; toS: number } | null = null
  for (let i = 1; ups && i < count; i++) {
    if (ups.y[i] >= 0 || ups.y[i - 1] < 0) continue
    const start = s[i]
    while (i < count - 1 && ups.y[i] < 0) i++
    const quarter = (s[i] - start) / 2
    span = { fromS: start - quarter, toS: s[i] + quarter }
    if (span.toS > rider) break
  }
  if (!span) throw new Error('a loop wave needs a loop on the track')
  return span
}

/** `slots` (`tubeSlots`) round one `leg` of the loop the rider is in or comes to next, either side of the rails, inside it. */
export function placeInLoop(table: ArcTable, riderIndex: number, trackScale: number, leg: LoopLeg, slots: readonly TubeSlot[]): Vec3[] {
  const { fromS, toS } = loopSpan(table, table.s[riderIndex])
  const { from, to } = HUNG[leg]
  return slots.map(({ along, out, up }) => {
    const { point: p, right, up: inward } = tableFrame(table, fromS + (toS - fromS) * (from + along * (to - from)))
    const side = Math.sign(out || 1) * (HANG.out[0] + Math.abs(out) * (HANG.out[1] - HANG.out[0])) * trackScale
    const rise = (HANG.up[0] + up * (HANG.up[1] - HANG.up[0])) * trackScale
    return { x: p.x + right.x * side + inward.x * rise, y: p.y + right.y * side + inward.y * rise, z: p.z + right.z * side + inward.z * rise }
  })
}
