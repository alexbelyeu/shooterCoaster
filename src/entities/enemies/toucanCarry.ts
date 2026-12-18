import type { EnemyWave } from '@/types/level'

/**
 * Level 8's spider clutches (#1612, carries-another): a carrying toucan flies a webbed clutch across the view and drops
 * it on the rails ahead, where it hatches `swarm` temple spiders (`toucanCarry.hot.ts` holds the flight and the fall).
 * Shot in the air, the clutch bursts harmlessly: a spider's points plus `burst`, the swarm's worth in one shot. The
 * toucan shot while it still carries pays `dropped` over its own points, and the clutch falls away unhatched.
 * Pure: `scoring.ts` counts every clutch burst into `maxScore`.
 */
export const CLUTCH = {
  swarm: 3,
  /** Points over the clutch's own (a temple spider's) for bursting it in the air. */
  burst: 30,
  burstLabel: 'Burst!',
  /** Points over the toucan's own for shooting it while it carries. */
  dropped: 10,
  droppedLabel: 'Dropped!',
} as const

/** A wave's spider clutches: one for each of its first `carriers` toucans. */
export function clutchCount(wave: Pick<EnemyWave, 'type' | 'count' | 'carriers'>): number {
  return wave.type === 'toucan' ? Math.min(wave.count, wave.carriers ?? 0) : 0
}

/** Where a carrier's clutch is: in its beak, falling to the rails, hatched there, burst in the air, or let fall unhatched. */
export const CLUTCH_STAGE = { held: 0, falling: 1, hatched: 2, burst: 3, dropped: 4 } as const
export type ClutchStage = (typeof CLUTCH_STAGE)[keyof typeof CLUTCH_STAGE]

/** One carrying toucan and its clutch, shared by the bird, the clutch and the swarm (`toucanCarry.hot.ts` moves it). */
export interface Carry {
  stage: ClutchStage
  /** The side of the rails it swings out to (±1), until its run picks the side it is on. */
  side: number
  /** Game seconds of the bird's flight, and of the clutch's (which goes on once the bird is shot). */
  age: number
  clock: number
  /** The clutch's clock when its stage last changed. */
  stageAt: number
  /** The car's ride distance last frame (-1 before the first) and its speed, smoothed. */
  sLast: number
  speed: number
  /** The bird's age when its run to the drop began (-1 before), and once it hands its flight back. */
  runAt: number
  done: boolean
  /** The drop: its ride distance, the point on the rails, the track's heading there (unit, in plan). */
  sDrop: number
  px: number
  py: number
  pz: number
  fx: number
  fz: number
  /** The run: from its start, past the swing out to its side, to over the drop point. */
  sx: number
  sy: number
  sz: number
  cx: number
  cy: number
  cz: number
  tx: number
  ty: number
  tz: number
  /** The bird this frame, and its heading in plan (radians, atan2 of z over x). */
  bx: number
  by: number
  bz: number
  heading: number
  /** Where the clutch left the beak. */
  ox: number
  oy: number
  oz: number
}

export function newCarry(side: number): Carry {
  return {
    stage: CLUTCH_STAGE.held, side, age: 0, clock: 0, stageAt: 0, sLast: -1, speed: 0, runAt: -1, done: false,
    sDrop: 0, px: 0, py: 0, pz: 0, fx: 0, fz: 1,
    sx: 0, sy: 0, sz: 0, cx: 0, cy: 0, cz: 0, tx: 0, ty: 0, tz: 0,
    bx: 0, by: 0, bz: 0, heading: 0, ox: 0, oy: 0, oz: 0,
  }
}
