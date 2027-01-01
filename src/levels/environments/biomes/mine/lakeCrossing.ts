import type { ArcTable } from '@/track/arcLength'
import { clamp01 } from '@/utils/ease'
import { beam, beside } from './mineFloor'
import type { MineLayout } from './mineLayout'

type V3 = [number, number, number]

/**
 * What the car passes on the lake (#2776), tall and close for an upright phone, in arc distance past the shift bell: the old
 * hoist's gantry, and the gate, `ribs` of crystal leaning together with water running off them (more ribs hide the bats).
 */
export const CROSSING = {
  hoist: { past: 1070, half: 34, top: 156 },
  gate: { past: 1530, ribs: 2, every: 110, foot: 84, apex: 170 },
} as const

/** The crystal that has broken into the drift, leaning over the car from both sides at 18 s (#2906), in arc distance past the bell: where it starts, and its ribs. */
export const VEIN = { past: -564, ribs: 4, every: 36, apex: 218 } as const

/** The crystals that wake as the car comes near and light the roof until it is past them (#3200), in arc distance past the bell: the drift's vein, then the lake's gate. */
export const WAKERS = [
  { from: -1330, to: VEIN.past + VEIN.ribs * VEIN.every, middle: VEIN.past + ((VEIN.ribs - 1) * VEIN.every) / 2, apex: VEIN.apex },
  { from: 1180, to: CROSSING.gate.past + CROSSING.gate.ribs * CROSSING.gate.every, middle: CROSSING.gate.past + CROSSING.gate.every / 2, apex: CROSSING.gate.apex },
] as const
/** The arc distance their light takes to come up and to die away: over half a second each, so it is no flash. */
export const WAKE_EASE = 120

/** How lit waker `w` is, 0..1, with the car `past` the shift bell. */
export function wakerLight(w: (typeof WAKERS)[number], past: number): number {
  return Math.min(clamp01((past - w.from) / WAKE_EASE), clamp01(1 - (past - w.to) / WAKE_EASE))
}

/** Where a waker's light comes from: its middle, at its ribs' tips. */
export const wakerPlace = (t: ArcTable, bellS: number, w: (typeof WAKERS)[number]): V3 => beside(t, bellS + w.middle, 0, 0, w.apex)

type Into = Pick<MineLayout, 'beams' | 'lanterns' | 'crystals' | 'pulleys' | 'drips'>

export function lakeCrossing(t: ArcTable, bellS: number, { beams, lanterns, crystals, pulleys, drips }: Into) {
  const at = (s: number, d: number, r: number, y?: number) => beside(t, bellS + s, d, r, y)
  const past = CROSSING.hoist.past
  const half = CROSSING.hoist.half
  const top = CROSSING.hoist.top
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
  const foot = CROSSING.gate.foot
  const apex = CROSSING.gate.apex
  const every = CROSSING.gate.every
  const ribs = CROSSING.gate.ribs
  for (let k = 0; k < ribs * 2; k++) {
    const side = k % 2 ? 1 : -1
    const s = CROSSING.gate.past + (k >> 1) * every
    const from = at(s, 0, side * foot)
    const violet = k % 3 === 0
    grow(from, at(s, side * 6, side * -8, apex + k * 5), 11, violet)
    grow(from, at(s, side * 22, side * (foot + 34), 112 + k * 6), 10, !violet)
    drips.push({ at: at(s, 9, side * 20, apex - 22), fall: apex - 40 })
  }
  for (let k = 0; k < VEIN.ribs; k++) {
    const side = k % 2 ? 1 : -1
    const s = VEIN.past + k * VEIN.every
    grow(at(s, 0, side * 72), at(s, 0, side * -15, VEIN.apex), 15, k % 3 === 0)
  }
}
