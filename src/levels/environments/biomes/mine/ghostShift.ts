import type { ArcTable } from '@/track/arcLength'
import type { BreakOutSlot } from '@/entities/spawning/breakOut'
import { GHOST_RISE } from '@/entities/spawning/joinEnemy'

type V3 = [number, number, number]

/**
 * The Ghost Shift (#1411, level 10's mid-run twist): as the car leaves the drift for the unlit cavern the shift bell rings
 * and the dead shift clocks on, a front running down the line ahead of the car at `lead` times its pace. Each cold lantern
 * on the cavern's line catches with ghost-green flame as the front reaches it, every `ghostEvery`th one freeing a ghost
 * lantern (the level's `breakOut` wave), and each machine starts as the front passes it. Everything here is in arc
 * distance along the track, so it keeps pace with the car under slow-mo; `ghostShift.test.ts` pins it.
 */
export const GHOST_SHIFT = {
  /** The front's pace down the line, times the car's. */
  lead: 4,
  /** The cavern's lanterns: the first this far past the bell, then every `every`, alternating sides `side` off the rails and `height` over them. */
  lanterns: { first: 90, every: 170, count: 11, side: 46, height: 18 },
  /** Every this many lanterns, one frees a ghost lantern as it catches. */
  ghostEvery: 2,
  /** Every lantern has caught by the time the car is this far past the bell (~3 s at the cavern's pace). */
  allCaught: 560,
} as const

export interface ShiftLantern {
  at: V3
  /** The rider's arc distance as it catches. */
  catchS: number
}

/** The rider's arc distance as the front, rung on at `bellS`, reaches arc distance `s` down the line. */
export function catchArc(bellS: number, s: number): number {
  return bellS + Math.max(0, s - bellS) / GHOST_SHIFT.lead
}

/** Arc sample at or after distance `s`. */
function sampleAt(t: ArcTable, s: number): number {
  let lo = 0
  let hi = t.count - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (t.s[mid] < s) lo = mid
    else hi = mid
  }
  return hi
}

/** The cavern's cold lanterns down the line from the bell, each on a post beside the rails, in the order they catch. */
export function shiftLanterns(t: ArcTable, bellS: number): ShiftLantern[] {
  const { first, every, count, side, height } = GHOST_SHIFT.lanterns
  const out: ShiftLantern[] = []
  for (let k = 0; k < count; k++) {
    const s = bellS + first + k * every
    const i = Math.min(sampleAt(t, s), t.count - 2)
    const dx = t.x[i + 1] - t.x[i]
    const dz = t.z[i + 1] - t.z[i]
    const l = Math.hypot(dx, dz) || 1
    const off = (k % 2 === 0 ? side : -side) / l
    out.push({ at: [t.x[i] - dz * off, t.y[i] + height, t.z[i] + dx * off], catchS: catchArc(bellS, s) })
  }
  return out
}

/**
 * The shift's ghost lanterns (the level's `breakOut` wave, `BiomeDefinition.breakOut`): every `ghostEvery`th cold lantern,
 * from the first, frees one as it catches, its flame lifting out of it (`GHOST_RISE`) to come after the car.
 */
export function shiftGhosts(lanterns: readonly ShiftLantern[]): BreakOutSlot[] {
  return lanterns
    .filter((_, k) => k % GHOST_SHIFT.ghostEvery === 0)
    .map(({ at: [x, y, z], catchS }) => ({ from: { x, y, z }, to: { x, y: y + GHOST_RISE.height, z }, breakS: catchS }))
}

/** The rider's arc distance as a machine at (`x`, `z`) starts: the front passing the point of the line past the bell nearest it. */
export function machineStart(t: ArcTable, bellS: number, x: number, z: number): number {
  let best = Infinity
  let at = bellS
  for (let i = sampleAt(t, bellS); i < t.count; i++) {
    const d = Math.hypot(t.x[i] - x, t.z[i] - z)
    if (d < best) {
      best = d
      at = t.s[i]
    }
  }
  return catchArc(bellS, at)
}

