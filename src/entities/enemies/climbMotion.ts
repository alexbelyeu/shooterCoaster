/**
 * The Climber's climb cycle (#453), in wall coordinates: `u` across, `v` up, world units. The spawner reads it on every
 * level, so its route (`climbRoute.ts`) and per-frame pose (`climbMotion.hot.ts`) load only with the gym.
 */
export const CLIMB = {
  /** Rise per move, one hand to the next hold (±15 %). */
  step: 26,
  drift: 8,
  margin: 30,
  /** Its origin stops this far under the top: hands on the lip, it tops out. */
  topOut: 30,
  /** Seconds: the lead hand reaches up, the body pulls up to it, a breath. */
  reach: 0.25,
  pull: 0.3,
  rest: 0.1,
  /** Every `clipEvery` moves it stops to clip a quickdraw for `clip` seconds. */
  clipEvery: 6,
  clip: 1.2,
  /** Where the lead arm ends a move (bent, its hand on the hold the body pulled up to). */
  bent: 0.35,
} as const

export interface ClimbRoute {
  /** Body positions, one per hold; the first is where it starts, the last at the top. */
  u: number[]
  v: number[]
  /** Game seconds each move starts, after the start; a move goes from hold `k` to `k + 1`. */
  moveStart: number[]
  duration: number
}

export type ClimbPhase = 'reach' | 'pull' | 'rest' | 'clip' | 'topped'

export interface ClimbPose {
  u: number
  v: number
  phase: ClimbPhase
  /** 0 left, 1 right; alternates move by move. */
  lead: 0 | 1
  /** Left and right arm, 0 (hand low on the wall) to 1 (at full reach overhead). */
  arms: [number, number]
  /** Hip roll, -1 to 1: the leg under the trailing arm steps up as the body pulls (a cross pattern). */
  legs: number
  /** Reached the top: it escapes (`EnemyBase` despawns it, unscored). */
  escaped: boolean
}
