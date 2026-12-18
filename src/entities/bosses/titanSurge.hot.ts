import { clamp01, smooth } from './bossCycle.hot'

/**
 * The Magma Titan's last phase, the surge (#1389), pure and allocation-free per frame. He dives into the Overflow's lake
 * and comes up riding a wall of lava after the backwards car: its front closes on the car, each hit on him knocks it back,
 * and once it reaches the car it breaks over it (the combo lost) and rears up again further back. His defeat crusts it
 * black a little short of the car.
 *
 * Distances are on the lake, from the rider's eye along where it looks (the car faces back here, so that is behind it).
 * The wave's local frame is the Titan's: +z towards the rider, +y up from the lake, +x across.
 */
export const SURGE = {
  /** Into the fight (boss age), the surge starts even if the vents and heart are still up. */
  latestS: 9,
  /** He sinks into the lake: short, since nothing of him is shootable until the wave rears. */
  diveS: 0.8,
  /** The wave rears up out of the lake with him on it. */
  riseS: 1,
  /** The front's distance from the rider as it rears. */
  startGap: 1250,
  /** Closing on the car, units a second. */
  closeSpeed: 200,
  /** Each hit on him knocks the front back this far, up to `maxGap`. */
  pushBack: 60,
  maxGap: 1450,
  /** Where it rears again after breaking over the car. */
  reformGap: 1100,
  /** His defeat carries the front on to here (or holds it, if nearer), crusting black over `crustS`. */
  crustGap: 240,
  crustS: 0.45,
  /** The crest's height over the lake: tall enough that its face and lip stand over the banks by the backwards stretch's rails (#1743). */
  crest: 400,
  /** Across, between its tapered ends: drawn in over the rails' line, where the banks either side don't hide it. */
  width: 1600,
  /** How far its ends trail behind its middle, so it curves round the rider. */
  trail: 260,
  /** Below the crest: his feet while only the crown is left (head and crown above it); while the heart is up, his chest is out too. */
  depthCrown: 1200,
  depthHeart: 830,
  /** His bob on the crest. */
  bob: 14,
} as const

/**
 * The wave's cross-section, from its back on the lake, over the crest (z 0, y 1), out to the curling lip and back under
 * to its face's foot: (z, y) in crests. The lip is `LIP_AHEAD` in front of the crest he rides.
 */
const PROFILE: readonly (readonly [number, number])[] = [
  [-2.4, -0.1], [-1.5, 0.42], [-0.7, 0.84], [-0.2, 0.98], [0.2, 0.99], [0.55, 0.9], [0.85, 0.72], [1, 0.5],
  [0.88, 0.36], [0.62, 0.32], [0.42, 0.22], [0.34, -0.1],
]
export const PROFILE_ROWS = PROFILE.length
const LIP_AHEAD = 1

/** How far in front of him its front (the lip) runs. */
export const SURGE_LIP = LIP_AHEAD * SURGE.crest

export interface Surge {
  /** The front's distance from the rider. */
  gap: number
  /** Boss age it last reared up (its start, or after breaking over the car). */
  rearAt: number
  /** Times it has broken over the car. */
  caught: number
}

/** Whether the surge starts now: once the vents and the heart are out, or at `SURGE.latestS` whatever is left. */
export function surgeDue(age: number, firstPhaseDone: boolean): boolean {
  return firstPhaseDone || age >= SURGE.latestS
}

export function startSurge(s: Surge, age: number): void {
  s.gap = SURGE.startGap
  s.rearAt = age
  s.caught = 0
}

/**
 * One frame: the front closes by `closeSpeed`, and `hits` knock it back. True if it reached the car this frame: it broke
 * over it and rears again at `reformGap`.
 */
export function surgeStep(s: Surge, dt: number, hits: number, age: number): boolean {
  s.gap = Math.min(SURGE.maxGap, s.gap - SURGE.closeSpeed * dt + hits * SURGE.pushBack)
  if (s.gap > 0) return false
  s.gap = SURGE.reformGap
  s.rearAt = age
  s.caught += 1
  return true
}

/** The crest's height over the lake `sinceRear` s after it reared: up out of the lake over `riseS`. */
export function surgeCrest(sinceRear: number): number {
  return SURGE.crest * smooth(sinceRear / SURGE.riseS)
}

/** The front after his defeat: carried on from `gapAtDefeat` to `crustGap` (never back) as it crusts, then still. */
export function crustedGap(gapAtDefeat: number, sinceDefeat: number): number {
  const to = Math.min(gapAtDefeat, SURGE.crustGap)
  return gapAtDefeat + (to - gapAtDefeat) * smooth(sinceDefeat / SURGE.crustS)
}

/** 1 molten … 0 crusted black, over `crustS` from his defeat. */
export function surgeHeat(sinceDefeat: number): number {
  return sinceDefeat < 0 ? 1 : 1 - clamp01(sinceDefeat / SURGE.crustS)
}

/** Below the crest his root rides at: the crown alone over it once the heart is out, his chest too while it is up. */
export function rideDepth(heartLive: boolean): number {
  return heartLive ? SURGE.depthHeart : SURGE.depthCrown
}

export interface Point3 {
  x: number
  y: number
  z: number
}

/**
 * A point of the wave in its local frame (relative to the crest he rides, on the lake): `u` -1 … 1 across, `row` along
 * `PROFILE`, `crest` its height now, `t` game seconds (it rolls and ripples on them, until `frozen`).
 */
export function wavePoint(out: Point3, u: number, row: number, crest: number, t: number): Point3 {
  const [pz, py] = PROFILE[row]
  const ends = u * u
  // Lower at its tapered ends, which trail behind its middle.
  const taper = 1 - 0.65 * ends * ends
  const ripple = Math.sin(u * 7 + t * 2.3 + row * 0.6) * 0.05 * py
  // The lip rolls forward and back.
  const roll = Math.max(0, pz) * 0.12 * Math.sin(t * 1.7 + u * 3)
  out.x = u * SURGE.width * 0.5
  out.y = crest * (py * taper + ripple)
  out.z = SURGE.crest * (pz + roll) - SURGE.trail * ends
  return out
}
