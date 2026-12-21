/**
 * Level 10's skeleton miner (#1339, `SkeletonMiner.tsx`): how its ore cart races the car along the side rail beside the
 * drift, and how it raises and swings its pick. Pure, in arc distances along the ride (the rail's `from` and `to`,
 * `mineLayout.ts` `sideRailLine`), so the race follows the ride if it is retimed. No allocations: the per-frame step
 * writes into its state.
 *
 * Each cart waits at the rail's start (a wave's carts one behind another) until the car comes up to it, keeps pace a
 * little ahead of the car for the first `hold` of the rail, then drops back, and is gone once it is behind the car.
 */
export const RACE = {
  /**
   * Arc units ahead of the car the first cart of a wave keeps pace, and how much further each next one keeps: far enough
   * that all three ride in the middle of the frame, not off its right edge beside the car (#2173).
   */
  ahead: 100,
  gap: 50,
  /** Carts in a wave before the places repeat. */
  slots: 3,
  /** Share of the car's run along the rail the carts keep pace for; by its end they have dropped `dropBack` further behind. */
  hold: 0.55,
  dropBack: 190,
  /** The cart's pull towards its place (rad/s, critically damped): a cart gathers speed, it never jumps. */
  omega: 3,
  /** Gone once this far behind the car: the rider has passed it. */
  behind: 40,
} as const

export interface RaceState {
  /** The cart's arc distance along the ride (on the rail) and its speed. */
  s: number
  v: number
  /** Where it was heading last step, for the place's own speed; NaN before the first step. */
  lastTarget: number
}

export function newRaceState(): RaceState {
  // eslint-disable-next-line sc/no-hot-path-alloc -- once per miner, at mount
  return { s: Number.NaN, v: 0, lastTarget: Number.NaN }
}

/** How far through the rail the car is: 0 at its start, 1 at its end (beyond either while it is off it). */
export function railShare(sCar: number, from: number, to: number): number {
  return (sCar - from) / (to - from)
}

/** The arc distance cart `slot` heads for with the car at `sCar`: its place beside the car, kept on the rail. */
export function raceTarget(sCar: number, from: number, to: number, slot: number): number {
  const u = railShare(sCar, from, to)
  const back = u <= RACE.hold ? 0 : ((u - RACE.hold) / (1 - RACE.hold)) * (RACE.ahead + RACE.dropBack)
  const step = (slot % RACE.slots) * RACE.gap
  return Math.min(to, Math.max(from + step, sCar + RACE.ahead + step - back))
}

/**
 * One step of `dt` s: the cart pulled towards its place (`raceTarget`) on a critically damped spring that follows the
 * place's own speed. Returns false once it is behind the car (gone).
 */
export function raceStep(state: RaceState, sCar: number, from: number, to: number, slot: number, dt: number): boolean {
  const target = raceTarget(sCar, from, to, slot)
  if (Number.isNaN(state.s) || !(dt > 0)) {
    state.s = target
    state.v = 0
  } else {
    const targetV = Number.isNaN(state.lastTarget) ? 0 : (target - state.lastTarget) / dt
    const w = RACE.omega
    // Semi-implicit: speed first, then place, stable at any frame time the game clamps to.
    state.v += (w * w * (target - state.s) + 2 * w * (targetV - state.v)) * dt
    state.s = Math.min(to, Math.max(from, state.s + state.v * dt))
    if (state.s === to && state.v > 0) state.v = 0
  }
  state.lastTarget = target
  return state.s >= sCar - RACE.behind
}

/**
 * The pick (`SkeletonMiner.tsx`'s arm, radians about the shoulder's x; negative raises it back over the shoulder): at
 * rest across the cart, raised over `PICK.raise` of the rail (the tell), held up and shaking, swung down at the car over
 * `PICK.swing`, then lowered again.
 */
export const PICK = {
  rest: 0.25,
  up: -2.5,
  down: 1.1,
  raise: [0.1, 0.3],
  swing: [0.42, 0.47],
  lower: 0.62,
  /** Turntable or no rail: seconds of one raise and swing, its share of the rail run against the clock. */
  cycle: 3,
} as const

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** The pick's angle at rail share `u`, shaking by `shake` (0..1, a clock's sine) while held up. */
export function pickSwing(u: number, shake: number): number {
  if (u < PICK.swing[0]) {
    const up = smooth(PICK.raise[0], PICK.raise[1], u)
    return PICK.rest + (PICK.up - PICK.rest) * up + (up === 1 ? 0.08 * shake : 0)
  }
  if (u < PICK.swing[1]) return PICK.up + (PICK.down - PICK.up) * smooth(PICK.swing[0], PICK.swing[1], u)
  return PICK.down + (PICK.rest - PICK.down) * smooth(PICK.swing[1], PICK.lower, u)
}
