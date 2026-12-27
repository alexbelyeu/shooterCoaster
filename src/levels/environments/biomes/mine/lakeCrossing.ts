import type { ArcTable } from '@/track/arcLength'
import { sampleAtOrAfter } from '@/track/setPieces'
import { hallFloor } from './config'
import { beam } from './mineFloor'
import type { Beam, Crystal, Drip } from './mineLayout'

type V3 = [number, number, number]

/**
 * What the car passes on the lake (#2776), in arc distance past the shift bell: the old hoist's gantry over the rails,
 * the barge that sank under it, and the crystal gate, ribs of crystal leaning together over the rails with water
 * running off them. All tall and close, for an upright phone's narrow view.
 */
export const CROSSING = {
  hoist: { past: 1070, half: 34, height: 118, arm: 78 },
  barge: { past: 1230, side: -62, length: 120, beam: 34, mast: 128 },
  gate: { past: 1400, ribs: 2, every: 80, foot: 84, apex: 132 },
} as const

/** A place on the line, `d` along it, `r` to the rider's right and at height `y`. */
type Place = (d: number, r: number, y: number) => V3

/** Places round the track's point at arc distance `s`, which runs level over the lake. */
function placesAt(t: ArcTable, s: number): { at: Place; y: number } {
  const i = sampleAtOrAfter(t, s)
  const dx = t.x[i + 1] - t.x[i - 1]
  const dz = t.z[i + 1] - t.z[i - 1]
  const l = Math.hypot(dx, dz)
  const [fx, fz] = [dx / l, dz / l]
  return { at: (d, r, y) => [t.x[i] + fx * d - fz * r, y, t.z[i] + fz * d + fx * r], y: t.y[i] }
}

const bed = ([x, , z]: V3) => hallFloor(x, z)

/** The gantry astride the rails, braced, its arm out over the barge with a block hanging off it, a lantern on the arm. */
function hoist(t: ArcTable, bellS: number, beams: Beam[], lanterns: V3[], pulleys: V3[]) {
  const { past, half, height, arm } = CROSSING.hoist
  const { at, y } = placesAt(t, bellS + past)
  const top = y + height
  for (const side of [-1, 1]) {
    for (const d of [-16, 16]) {
      const foot = at(d * 1.6, side * (half + 14), 0)
      beam(beams, [foot[0], bed(foot), foot[2]], at(d, side * half, top), 7)
    }
    beam(beams, at(-22, side * (half + 8), y + 4), at(17, side * (half + 2), top - 34), 4)
    beam(beams, at(-16, side * half, top), at(16, side * half, top), 7)
  }
  beam(beams, at(0, -arm, top + 3), at(0, half + 12, top + 3), 9)
  beam(beams, at(0, -half, top - 34), at(0, half, top - 34), 6)
  beam(beams, at(0, -half, top - 34), at(0, -arm + 8, top), 4)
  beam(beams, at(0, 8 - arm, top), at(0, 8 - arm, y + 52), 1.8, true)
  pulleys.push(at(0, 8 - arm, y + 40))
  lanterns.push(at(4, half - 10, top - 44))
}

/** The barge, down by the stern: a planked hull, ribs where the planks have gone, its mast leaning over the rails. */
function barge(t: ArcTable, bellS: number, beams: Beam[], lanterns: V3[]) {
  const { past, side, length, beam: width, mast } = CROSSING.barge
  const { at, y } = placesAt(t, bellS + past)
  /** A place on the hull: `k` -1 its sunken stern to 1 its bow, `r` across and `h` up it. */
  const hull = (k: number, r: number, h: number) => at((k * length) / 2, side + r, y - 26 + 14 * k + h)
  const half = width / 2
  for (const r of [-1, 1]) {
    for (const h of [6, 14, 22]) {
      beam(beams, hull(-1, r * half, h), hull(0.55, r * half, h), 7)
      beam(beams, hull(0.55, r * half, h), hull(1.1, 0, h + 5), 7)
    }
    for (const k of [-0.7, -0.35, 0, 0.35]) beam(beams, hull(k, r * half, 0), hull(k, r * (half + 3), 34), 4)
  }
  for (let k = -0.9; k <= 0.5; k += 0.2) beam(beams, hull(k, -half, 18), hull(k, half, 18), 6)
  const head = hull(0.1, 20, mast)
  beam(beams, hull(-0.1, 0, 0), head, 6)
  beam(beams, hull(-0.25, 2, mast * 0.72), hull(0.4, 26, mast * 0.82), 3.5)
  beam(beams, head, hull(1.1, 0, 27), 1.4, true)
  lanterns.push(hull(1.1, 0, 44))
  beam(beams, hull(1.1, 0, 27), hull(1.1, 0, 40), 2.4, true)
}

/** The crystal gate: at each rib two great crystals from the lake's bed meeting over the rails, shorter ones at their feet, drips off their tips. */
function crystalGate(t: ArcTable, bellS: number, out: Crystal[], drips: Drip[]) {
  const { past, ribs, every, foot, apex } = CROSSING.gate
  const grow = (from: V3, to: V3, radius: number, violet: boolean) => {
    const d: V3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
    const height = Math.hypot(...d)
    out.push({ at: from, dir: [d[0] / height, d[1] / height, d[2] / height], height, radius, violet })
  }
  for (let k = 0; k < ribs; k++) {
    const { at, y } = placesAt(t, bellS + past + k * every)
    for (const side of [-1, 1]) {
      const from = at(0, side * foot, 0)
      from[1] = bed(from)
      const violet = (k + (side > 0 ? 1 : 0)) % 2 === 0
      grow(from, at(side * 6, side * -8, y + apex + k * 12), 11, violet)
      grow(from, at(side * 22, side * (foot + 34), y + 74 + k * 14), 10, !violet)
      grow(from, at(side * -26, side * (foot + 4), y + 38), 8, violet)
      for (const d of [-9, 9]) drips.push({ at: at(d, side * 20, y + apex - 22), fall: apex })
    }
  }
}

/** Adds the crossing's passings to the mine's layout, what stands in the water last, so nothing placed before it moves. */
export function lakeCrossing(t: ArcTable, bellS: number, into: { beams: Beam[]; lanterns: V3[]; crystals: Crystal[]; pulleys: V3[]; drips: Drip[] }) {
  hoist(t, bellS, into.beams, into.lanterns, into.pulleys)
  barge(t, bellS, into.beams, into.lanterns)
  crystalGate(t, bellS, into.crystals, into.drips)
}
