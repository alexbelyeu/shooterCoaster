import type { ArcTable } from '@/track/arcLength'
import type { BreakOutSlot } from '@/entities/spawning/breakOut'
import { GHOST_RISE } from '@/entities/spawning/joinEnemy'
import { sampleAtOrAfter } from '@/track/setPieces'

type V3 = [number, number, number]

/**
 * The Ghost Shift (#1411): from the bell a front runs down the line at `lead` times the car's pace, lighting each cold
 * lantern and starting each machine as it passes. All in arc distance, so it keeps pace with the car under slow-mo.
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
  catchS: number
}

/** The rider's arc distance as the front, rung on at `bellS`, reaches arc distance `s` down the line. */
export function catchArc(bellS: number, s: number): number {
  return bellS + Math.max(0, s - bellS) / GHOST_SHIFT.lead
}

/** The cavern's cold lanterns down the line from the bell, each on a post beside the rails, in the order they catch. */
export function shiftLanterns(t: ArcTable, bellS: number): ShiftLantern[] {
  const { first, every, count, side, height } = GHOST_SHIFT.lanterns
  const out: ShiftLantern[] = []
  for (let k = 0; k < count; k++) {
    const s = bellS + first + k * every
    const i = Math.min(sampleAtOrAfter(t, s), t.count - 2)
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
  for (let i = sampleAtOrAfter(t, bellS); i < t.count; i++) {
    const d = Math.hypot(t.x[i] - x, t.z[i] - z)
    if (d < best) {
      best = d
      at = t.s[i]
    }
  }
  return catchArc(bellS, at)
}


/**
 * A score's bar (docs/audio/SCORE-FORMAT.md): its beat in seconds and beats to the bar, from its header's `tempo` (beats
 * a minute) and `beats`. The stamp keeps it when the score isn't playing (`Features.tsx`); `ghostShift.test.ts` pins it to
 * the compiled score's own bar.
 */
export function scoreMeter(text: string): { beatS: number; beats: number } {
  const header = (key: string) => Number(new RegExp(`^${key}\\s+(\\d+)`, 'm').exec(text)?.[1])
  const tempo = header('tempo')
  const beats = header('beats')
  if (!(tempo > 0 && beats > 0)) throw new Error('score has no tempo or beats')
  return { beatS: 60 / tempo, beats }
}
