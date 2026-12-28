import type { ArcTable } from '@/track/arcLength'
import { beam, beside } from './mineFloor'
import type { MineLayout } from './mineLayout'

type V3 = [number, number, number]

/**
 * What the car passes on the lake (#2776), tall and close for an upright phone, in arc distance past the shift bell: the old
 * hoist's gantry, and the gate, `ribs` of crystal leaning together with water running off them (more ribs hide the bats).
 */
export const CROSSING = {
  hoist: { past: 1070, half: 34, top: 156 },
  gate: { past: 1400, ribs: 2, every: 80, foot: 84, apex: 170 },
} as const

/** The crystal that has broken into the drift, leaning over the car from both sides at 18 s (#2906): where it starts, past the bell. */
const VEIN = -564

type Into = Pick<MineLayout, 'beams' | 'lanterns' | 'crystals' | 'pulleys' | 'drips'>

export function lakeCrossing(t: ArcTable, bellS: number, { beams, lanterns, crystals, pulleys, drips }: Into) {
  const at = (s: number, d: number, r: number, y?: number) => beside(t, bellS + s, d, r, y)
  const { past, half, top } = CROSSING.hoist
  const wood = (a: [number, number, number?], b: [number, number, number?], thick: number) => beam(beams, at(past, ...a), at(past, ...b), thick)
  for (const side of [-half, half]) {
    for (const d of [-16, 16]) wood([d * 1.6, side * 1.4], [d, side, top], 7)
    wood([-22, side * 1.2, 42], [17, side, top - 34], 4)
    wood([-16, side, top], [16, side, top], 7)
  }
  wood([0, -78, top], [0, 46, top], 9)
  wood([0, -half, top - 34], [0, half, top - 34], 6)
  wood([0, -70, top], [0, -70, 90], 2)
  pulleys.push(at(past, 0, -70, 78))
  lanterns.push(at(past, 4, 24, top - 44))

  const grow = (from: V3, to: V3, radius: number, violet: boolean) => {
    const d = to.map((v, i) => v - from[i])
    const height = Math.hypot(...d)
    crystals.push({ at: from, dir: d.map((v) => v / height) as V3, height, radius, violet })
  }
  const { foot, apex, every, ribs } = CROSSING.gate
  for (let k = 0; k < ribs * 2; k++) {
    const side = k % 2 ? 1 : -1
    const s = CROSSING.gate.past + (k >> 1) * every
    const from = at(s, 0, side * foot)
    const violet = k % 3 === 0
    grow(from, at(s, side * 6, side * -8, apex + k * 5), 11, violet)
    grow(from, at(s, side * 22, side * (foot + 34), 112 + k * 6), 10, !violet)
    drips.push({ at: at(s, 9, side * 20, apex - 22), fall: apex - 40 })
    // The vein in the drift
    grow(at(VEIN + k * 36, 0, side * -72), at(VEIN + k * 36, 0, side * 15, 218 - k * 12), 15, violet)
  }
}
