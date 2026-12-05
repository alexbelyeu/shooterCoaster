import type { Vector3 } from 'three'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { ArcTable } from '@/track/arcLength'
import { distanceAtT, indexAtT, tAtDistance } from '@/track/arcLength.hot'
import { clamp01, inWindow, smooth, windowAmount, type ExposureWindow, type FlatDir, type LeadTiming } from './bossCycle.hot'
import { fallDrop, frameAnchor } from './bossAim.hot'

/**
 * The Helicopter's motion (Neon Metropolis's finale, #325), pure and on game time so a test can sample it.
 * Local frame: +z is the nose, +y up. Distances are world units, angles radians.
 */
export const HELI = {
  /**
   * Its anchor ahead of the rider on the rider's heading, `above` the point the camera looks at that far ahead (so it
   * stays in frame as the car pitches down a descent, #966), and never lower than `minClearance` over the street.
   * `above` is 100 (10° over the look point), not 40, so the rider's line to it clears the towers between: at 40 the
   * blocks beside the avenue hid it for 2.5 s of the fight's first lunges after the helix (#989). `minClearance` is 60,
   * not 120: down the face-off's descent the camera pitches below the street ahead, and 120 over it put the Helicopter out
   * of the top of the frame (#1185).
   */
  ahead: 560,
  above: 100,
  minClearance: 60,
  /**
   * The camera's pitch it follows, as a slope (rise over run), is held within this looking down. Looking up it follows
   * all the way, `ahead` measured along the look so it stays as far off: level 7's climb (#1407) looks ~70° up.
   */
  maxLookSlope: 0.4,
  /**
   * It weaves across the street ahead, `side` either way, one sweep every `2π / weaveRate` s: within the street canyon,
   * since any further over the blocks puts the towers between it and the rider (#871).
   */
  side: 24,
  /**
   * Looking up, out of the canyon, or with the rail ahead climbing (`railRise`), it leans over to the left, to
   * `climbLean` at a slope of `maxLookSlope`: on level 7's climb (#1407) the rail runs up the middle of the view, and
   * straight ahead it hid behind it, from the face-off's end to the climb's top. Any further over and the rooftop
   * circuit's support towers stand in the line.
   */
  climbLean: -120,
  weaveRate: 0.35,
  /** It eases to its anchor over this; `HELI_HEADING` leads the turn by about as much, so through a turn it holds in view. */
  followTau: 0.25,
  /** It drops in from `dropIn` above its anchor over `dropSeconds` (the tell's beam comes from up there). */
  dropIn: 260,
  dropSeconds: 1.6,
  /** Turned off facing the rider so its side (the tail rotor) shows: a three-quarter view. */
  quarter: 0.65,
  /** Rotor spins, radians a second. */
  mainRotor: 22,
  tailRotor: 40,
} as const

/**
 * Its heading: the rider's, eased over `headingTau` and turned on by the measured turn rate × `lead` (`leadHeading`, the
 * Golden Blimp's rule). It once only followed, over 0.5 s, and with `followTau` (1 s then) it trailed ~50° round level
 * 7's rooftop circuit (#1407), off the side of the frame; the lead covers both lags.
 */
export const HELI_HEADING: LeadTiming = { rateTau: 0.6, headingTau: 0.3, lead: 0.55 }

/** The searchlight's spot on the street, from the camera along the rider's heading: ahead, swept across it. */
export const BEAM = {
  ahead: 300,
  aheadSwing: 70,
  side: 130,
  /** The sweep across and the swing along, radians a second. */
  sweepRate: 1.2,
  swingRate: 0.7,
  /** During the tell the spot comes in from this far off to the side, out of the frame. */
  tellSide: 900,
} as const

/**
 * Once its searchlight and tail rotor are gone it lunges at the rider on this beat, `LUNGE_PITCH` nose down, which tips
 * its rotor hub into view: the hub can be shot only then (#1059), 3 s of each 3.5 so the frame is never empty for long
 * (#1185). Seconds since the hub was first exposed.
 */
export const HUB_LUNGE: ExposureWindow = { first: 0, period: 3.5, openS: 3, rampS: 0.4 }
export const LUNGE_PITCH = 0.25

/** Extra nose-down pitch of its lunge, 0 between lunges. */
export function lungePitch(sinceExposed: number): number {
  return LUNGE_PITCH * windowAmount(HUB_LUNGE, sinceExposed)
}

export function hubShut(sinceExposed: number): boolean {
  return !inWindow(HUB_LUNGE, sinceExposed)
}

/** Losing its tail rotor: it yaws back and forth, as a real one would spin. */
export const TAIL_LOST_WOBBLE = { amplitude: 0.45, rate: 2.6 } as const

/** Its defeat: it spins up and falls into the street, trailing smoke. */
export const HELI_FALL = {
  /** Spin, radians a second, reached after `spinRamp` s. */
  spin: 9,
  spinRamp: 0.8,
  gravity: 170,
  /** Nose-down pitch it tips to as it falls. */
  pitch: 0.55,
  exitSeconds: 3.5,
  /** A smoke puff off its tail every this many seconds. */
  smokeEvery: 0.45,
} as const

export interface HeliPose {
  /** Bob, added to its height. */
  dy: number
  pitch: number
  roll: number
  /** Yaw added to its facing (the quarter turn, the tail-lost wobble, the defeat's spin). */
  yaw: number
  /** How far it has fallen since its defeat. */
  drop: number
}

/** Extra height while it drops in after its arrival: `dropIn` at 0 s, eased to 0 by `dropSeconds`. */
export function dropInHeight(age: number): number {
  return HELI.dropIn * (1 - smooth(clamp01(age / HELI.dropSeconds)))
}

/** The angle it has spun through `t` s after its defeat: the rate ramps up linearly, then holds. */
export function fallSpin(t: number): number {
  if (t <= 0) return 0
  const { spin, spinRamp } = HELI_FALL
  if (t < spinRamp) return (spin * t * t) / (2 * spinRamp)
  return spin * (t - spinRamp / 2)
}


/**
 * Its pose at `age` s of its fight: a slow bob, a nose-down tilt that breathes and a lazy bank; without its tail rotor
 * a yaw wobble; `sinceDefeat` ≥ 0 its spin and fall (-1 while it fights).
 */
export function heliPose(out: HeliPose, age: number, tailLost: boolean, sinceDefeat: number): HeliPose {
  out.dy = Math.sin(age * 1.1) * 12 + Math.sin(age * 2.3 + 1) * 4
  out.pitch = 0.1 + Math.sin(age * 0.8) * 0.06
  out.roll = Math.sin(age * 0.55 + 1) * 0.08
  out.yaw = HELI.quarter * Math.sin(age * 0.25 + 0.6)
  if (tailLost) {
    const { amplitude, rate } = TAIL_LOST_WOBBLE
    out.yaw += amplitude * Math.sin(age * rate) + 0.3 * amplitude * Math.sin(age * rate * 2.1 + 0.7)
    out.roll += 0.06 * Math.sin(age * rate * 1.3)
  }
  out.drop = 0
  if (sinceDefeat >= 0) {
    out.yaw += fallSpin(sinceDefeat)
    out.pitch += (HELI_FALL.pitch - out.pitch) * clamp01(sinceDefeat / 1.2)
    out.drop = fallDrop(sinceDefeat, HELI_FALL.gravity)
  }
  return out
}

export interface BeamSpot {
  /** Along the rider's heading from the camera. */
  ahead: number
  /** Across it, to the rider's right. */
  side: number
}

/**
 * The searchlight's spot `t` s into the sweep: on the street ahead, swept across the track and swinging along it.
 * `tell` (0 → 1 over the boss's tell) brings it in from off the side of the frame; 1 once it has arrived.
 */
export function beamSpot(out: BeamSpot, t: number, tell = 1): BeamSpot {
  out.ahead = BEAM.ahead + BEAM.aheadSwing * Math.sin(t * BEAM.swingRate)
  out.side = BEAM.side * Math.sin(t * BEAM.sweepRate) + BEAM.tellSide * (1 - smooth(clamp01(tell)))
  return out
}

/**
 * Where it hovers `age` s into its fight: ahead of the camera on the rider's heading `h`, weaving across the street.
 * `slope` is the camera's pitch as rise over run (`lookSlope()`), 0 for a level look, and `rise` the rail's ahead
 * (`railRise`); the framing is `frameAnchor`'s.
 */
export function anchorAt(out: Vector3, cam: Vector3, h: FlatDir, age: number, ground: HeightFunction, slope = 0, rise = 0): Vector3 {
  const up = Math.max(slope, 0)
  const ahead = HELI.ahead / Math.hypot(1, up)
  const lean = clamp01(Math.max(up, rise) / HELI.maxLookSlope)
  const side = HELI.climbLean * lean + HELI.side * Math.sin(age * HELI.weaveRate)
  frameAnchor(out, cam, h, ahead, side, HELI, ground, Math.min(slope, 0)).y += up * ahead
  return out
}

/**
 * How steeply the rail climbs under where it hovers: the track's rise from track parameter `t` to `HELI.ahead` further
 * along, over that distance, 0 where it doesn't climb (`anchorAt`'s `rise`).
 */
export function railRise(table: ArcTable, t: number): number {
  const at = indexAtT(table, t)
  const ahead = indexAtT(table, tAtDistance(table, distanceAtT(table, t) + HELI.ahead))
  return Math.max(0, (table.y[ahead] - table.y[at]) / HELI.ahead)
}

/** The searchlight's spot on the street for `spot`, on the rider's heading `h` from the camera. */
export function spotAt(out: Vector3, cam: Vector3, h: FlatDir, spot: BeamSpot, ground: HeightFunction): Vector3 {
  out.set(cam.x + h.x * spot.ahead - h.z * spot.side, 0, cam.z + h.z * spot.ahead + h.x * spot.side)
  out.y = ground(out.x, out.z) + 1
  return out
}
