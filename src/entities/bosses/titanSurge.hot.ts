import { TITAN_BODY } from './bossBodies'
import { clamp01, smooth } from './bossCycle.hot'

/**
 * The Magma Titan's last phase, the surge (#1389), pure and allocation-free per frame. He dives into the Overflow's lake
 * and comes up out of the face of a wall of lava that runs after the backwards car: its front closes on the car, each hit on him knocks it back,
 * and once it reaches the car it breaks over it (the combo lost) and rears up again further back. His defeat crusts it
 * black well short of the car.
 *
 * Distances are on the lake, from the rider's eye along where it looks (the car faces back here, so that is behind it).
 * The wave's local frame is the Titan's: +z towards the rider, +y up from the lake, +x across.
 */
export const SURGE = {
  /** Into the fight (boss age), the surge starts even if the vents and heart are still up: as his second open chest (`TITAN_BEAT`) is about to shut. */
  latestS: 9.5,
  /** He sinks into the lake: short, since nothing of him is shootable until the wave rears. With `riseS`, out of the picture 0.8 s at most (#3273). */
  diveS: 0.35,
  /** The wave rears up out of the lake with him on it. */
  riseS: 0.7,
  /** The front's distance from the rider as it rears: near enough that he fills the frame from the lake to its top (#2292), far enough that a slow player's ride ends before it reaches the car (#3099). */
  startGap: 1040,
  /** Closing on the car, units a second. */
  closeSpeed: 135,
  /** Each hit on him knocks the front back this far, up to `maxGap`. */
  pushBack: 60,
  maxGap: 1120,
  /** Where it rears again after breaking over the car. */
  reformGap: 900,
  /** His defeat carries the front on to here (or holds it, if nearer), crusting black over `crustS`: far enough to see him fall whole. */
  crustGap: 800,
  crustS: 0.45,
  /** The crest's height over the lake: tall enough that its face and lip stand over the banks by the backwards stretch's rails (#1743). */
  crest: 460,
  /** Across, between its tapered ends: wide enough to stand up either side of him. */
  width: 2400,
  /** How far its ends trail behind its middle, so it curves round the rider. */
  trail: 260,
  /** He bursts out of the wave's face, this far behind its front, with the crest curling over the lake `behind` him. */
  stand: 300,
  behind: 480,
  /** His feet under the lake: out of it from the chest up (#2292). */
  depth: 810,
  /** That much deeper as it rears: his crown just breaks the lake, so there is something to shoot from the first moment. */
  rearFrom: 400,
  /** The steepest his crown stands over the rider's eye, as a slope: nearer than that allows, he stoops, so it stays in the frame. */
  crownSlope: 0.42,
  /** Once the crown is down to this share of its hp he raises both fists over his head, eased over `raiseTau` s. */
  raiseAt: 0.45,
  raiseTau: 0.3,
  /** He rears this far to the right (-: left) of the heading, clear of the hill that hid his last vent from a slow rider, and swings in to it over `swingS` (#3273). */
  rearSide: -130,
  swingS: 3,
  /** His bob in the swell. */
  bob: 14,
  /** The surge follows where the rider looks, eased over this many seconds so the track's sway doesn't swing it… */
  headingTau: 0.6,
  /** …but never this far (rad) behind it: the last turntable turns the car half round in 2 s, and the eased wave left the view (#3048). */
  maxTrail: 0.25,
} as const

/**
 * The wave's cross-section, from its back on the lake, over the crest (z 0, y 1), out to the curling lip and back under
 * to its face's foot: (z, y) in crests. The lip is one crest in front of it.
 */
const PROFILE: readonly (readonly [number, number])[] = [
  [-2.4, -0.1], [-1.5, 0.42], [-0.7, 0.84], [-0.2, 0.98], [0.2, 0.99], [0.55, 0.9], [0.85, 0.72], [1, 0.5],
  [0.88, 0.36], [0.62, 0.32], [0.42, 0.22], [0.34, -0.1],
]
export const PROFILE_ROWS = PROFILE.length

/**
 * His surge after dark (#2952): his crown cools once the rider lets up on it, and `letUpS` after the last hit it crusts shut
 * for `crustS`, then flares open for as long again. By day it burns open all through. Not hit yet, it waits. `letUpS` is over
 * a second, so a beginner's one hit a second keeps him burning (#3072).
 */
export const SURGE_NIGHT = { label: 'Keep Him Burning!', letUpS: 1.3, crustS: 0.6, coolest: 0.3 } as const

const coolingCycle = (sinceHit: number) => sinceHit % (SURGE_NIGHT.letUpS + SURGE_NIGHT.crustS)

/** `sinceHit`: seconds since the surge's last hit on him, negative before its first. */
export function crownCrusted(sinceHit: number): boolean {
  return sinceHit >= 0 && coolingCycle(sinceHit) >= SURGE_NIGHT.letUpS
}

/** The open crown's glow, 1 just hit … `coolest` as it crusts over. */
export function crownHeat(sinceHit: number): number {
  if (sinceHit < 0) return 1
  return 1 - (1 - SURGE_NIGHT.coolest) * clamp01(coolingCycle(sinceHit) / SURGE_NIGHT.letUpS)
}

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

/** One frame of the surge's heading (unit) after the rider's flat look (unit): eased, at most `SURGE.maxTrail` behind it. */
export function followLook(heading: { x: number; z: number }, look: { x: number; z: number }, dt: number): void {
  const angle = Math.atan2(look.x * heading.z - look.z * heading.x, look.x * heading.x + look.z * heading.z)
  const trail = Math.max(-SURGE.maxTrail, Math.min(SURGE.maxTrail, angle * Math.exp(-dt / SURGE.headingTau)))
  const cos = Math.cos(trail)
  const sin = Math.sin(trail)
  heading.x = look.x * cos - look.z * sin
  heading.z = look.z * cos + look.x * sin
}

/** The crest's height over the lake `sinceRear` s after it reared: up out of the lake over `riseS`. */
export function surgeCrest(sinceRear: number): number {
  return SURGE.crest * smooth(sinceRear / SURGE.riseS)
}

/** How far off the heading he rides `sinceRear` s after he reared (+ right). */
export function surgeSide(sinceRear: number): number {
  return SURGE.rearSide * (1 - smooth(sinceRear / SURGE.swingS))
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

/** `SURGE`'s share of `rideDepth`: passed whole, `SURGE` would ship as an object (#3328). */
const SURGE_DEPTH = { depth: SURGE.depth, crownSlope: SURGE.crownSlope }

/** His root under the lake: `depth`, or deeper once he is so near (`distance` from the rider) that his crown would stand over `crownSlope`. */
export function rideDepth(distance: number, eyeOverLake: number, { depth, crownSlope }: { depth: number; crownSlope: number } = SURGE_DEPTH): number {
  return Math.max(depth, TITAN_BODY.crown[1] - eyeOverLake - crownSlope * distance)
}

export interface Point3 {
  x: number
  y: number
  z: number
}

/**
 * A point of the wave in its local frame (from under its crest, on the lake): `u` -1 … 1 across, `row` along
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
