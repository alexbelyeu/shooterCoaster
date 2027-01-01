import type { Vector3 } from 'three'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { ArcTable } from '@/track/arcLength'
import { distanceAtT, indexAtT, tAtDistance } from '@/track/arcLength.hot'
import { clamp01, inWindow, smooth, windowAmount, type ExposureWindow } from './bossCycle.hot'
import { fallDrop, frameAnchor, type FlatDir, type FrameRule, type LeadTiming } from './bossAim.hot'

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
  /** It weaves across its place, `side` either way, one sweep every `2π / weaveRate` s: any wider crossed the rails (#2900). */
  side: 10,
  weaveRate: 0.35,
  /** It eases to its anchor over this; `HELI_HEADING` leads the turn by about as much, so through a turn it holds in view. */
  followTau: 0.15,
  /**
   * It drops in from `dropIn` above its anchor over `dropSeconds`, starting `dropLead` before it arrives: the tell's beam
   * comes down with it, and its searchlight and tail rotor are near the middle of the view soon after they can be shot (#2259).
   */
  dropIn: 260,
  dropSeconds: 1.6,
  dropLead: 1,
  /** Rotor spins, radians a second. */
  mainRotor: 22,
  tailRotor: 40,
} as const
/** `frameAnchor`'s part of `HELI`: `HELI` itself is only ever read by field, so the build turns it into plain numbers (#2851). */
const HELI_FRAME: FrameRule = { above: HELI.above, minClearance: HELI.minClearance, maxLookSlope: HELI.maxLookSlope }

/**
 * Its heading: the rider's, eased over `headingTau` and turned on by the measured turn rate × `lead` (`leadHeading`, the
 * Golden Blimp's rule). It once only followed, over 0.5 s, and with `followTau` (1 s then) it trailed ~50° round level
 * 7's rooftop circuit (#1407), off the side of the frame; the lead covers both lags.
 */
export const HELI_HEADING: LeadTiming = { rateTau: 0.25, headingTau: 0.15, lead: 0.3 }

/** The searchlight's spot on the street, from the camera along the rider's heading: ahead, swept across it about `middle`, on the left, clear of the rails (#2900). */
export const BEAM = {
  ahead: 260,
  aheadSwing: 50,
  middle: -80,
  side: 50,
  /** The sweep across and the swing along, radians a second. */
  sweepRate: 1.2,
  swingRate: 0.7,
  /** During the tell the spot comes in from this far off to the side, out of the frame. */
  tellSide: 900,
  /** As it dodges (`LAMP_DODGE`) the spot comes in this much nearer the car and the rails, still under them: big in the frame, it makes a new picture where the move alone did not (#3277). */
  dodgeAhead: -100,
  dodgeSide: 20,
} as const

/**
 * Once its searchlight and tail rotor are gone it lunges at the rider on this beat, once it has turned round (`first`), `LUNGE_PITCH` nose down, which tips
 * its rotor hub into view: the hub can be shot only then (#1059), 2.5 s of each 3.1 (#1753: its escorts fill the frame
 * between, #1185; shut any longer and there is nothing of it to shoot for too long, #2651), so at the pacing step's hit rate it falls on the rooftop circuit (#1720). Seconds since the hub was first exposed.
 */
export const HUB_LUNGE: ExposureWindow = { first: 0.7, period: 3.1, openS: 2.5, rampS: 0.4 }
export const LUNGE_PITCH = 0.25

/** Extra nose-down pitch of its lunge, 0 between lunges. */
export function lungePitch(sinceExposed: number): number {
  return LUNGE_PITCH * windowAmount(HUB_LUNGE, sinceExposed)
}

export function hubShut(sinceExposed: number): boolean {
  return !inWindow(HUB_LUNGE, sinceExposed)
}

/**
 * Its place for each `damageStage`, from the camera: `near` a share of the full distance (closer as it breaks, #2651; an upright phone cuts the
 * cabin off under 0.55), `side` to the right and `up` over the look at that distance. Always left of the rails (#2900): the right is a tower.
 */
export const STATIONS = [
  { near: 0.85, side: -112, up: 10 },
  { near: 0.64, side: -92, up: 65 },
  { near: 0.62, side: -128, up: -75 },
  { near: 0.6, side: -135, up: -50 },
  { near: 0.58, side: -128, up: 20 },
] as const
/** Its place once its searchlight has taken `hits` shots, its tail rotor gone: it swings out from the rider's aim, so a slow one's fight isn't one picture (#3095). */
export const LAMP_DODGE = { hits: 2, near: 0.62, side: -137, up: -40 } as const
export const STATION_TAU = 0.45
/** Its turn off facing the rider while it has its tail rotor (#2900): tail first, the rotor clear of its cabin. */
export const TAIL_ON = -2.88
export interface StationPlace {
  near: number
  side: number
  up: number
}

/** Moves its anchor `out` to `place`, `up` across the look `slope`: on a climb straight up would only be further off. */
export function takeStation(out: Vector3, cam: Vector3, h: FlatDir, slope: number, place: StationPlace): Vector3 {
  const rise = Math.max(slope, 0)
  const up = place.up / Math.hypot(1, rise)
  out.x -= h.z * place.side + h.x * up * rise
  out.z += h.x * place.side - h.z * up * rise
  out.y += up
  return out.lerp(cam, 1 - place.near)
}

/**
 * Its places on the roofs' orbit, each from `from` seconds after it went over to it: the car turns under it so evenly that in one place
 * it is one picture (#3053). The swoop goes `up` into the sky: against the city it was no new picture by sunrise (#3302). Any nearer and it is over the circuit's rails.
 */
export const ROOF_STATIONS: readonly (StationPlace & { from: number })[] = [
  { from: 0, near: 0.7, side: 0, up: 0 },
  { from: 2.6, near: 0.46, side: 0, up: 85 },
]

export function roofStation(seconds: number): StationPlace {
  let i = ROOF_STATIONS.length - 1
  while (i > 0 && seconds < ROOF_STATIONS[i].from) i--
  return ROOF_STATIONS[i]
}

/** The share of its hub's hp at which its engine catches fire: at the default player's rate, as its first lunge ends. */
export const FIRE_AT = 0.8
/** And at which it is failing. */
export const FAILING_AT = 0.55

/** How broken it is: a stage for its searchlight, one for its tail rotor, and one each as `hub` (its share of hp left) comes down to `FIRE_AT` and `FAILING_AT`. */
export function damageStage(lampLost: boolean, tailLost: boolean, hub: number): number {
  return Number(lampLost) + Number(tailLost) + Number(hub <= FIRE_AT) + Number(hub <= FAILING_AT)
}

/** Its damage shows (#2651): a list to one side by its hub's hp, a smoke puff every so many seconds by stage, its dead searchlight swinging on its cable. */
export const LIMP = { roll: 0.28, smokeEvery: [Infinity, 0.9, 0.6, 0.45, 0.45], lampSwing: 0.8, lampRate: 3.4 } as const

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
} as const

export interface HeliPose {
  /** Bob, added to its height. */
  dy: number
  pitch: number
  roll: number
  /** Yaw added to its facing (the tail-lost wobble, the defeat's spin). */
  yaw: number
  /** How far it has fallen since its defeat. */
  drop: number
}

/** Extra height while it drops in, `age` s after its arrival (negative in the tell): `dropIn` until `dropLead` before it, eased to 0 over `dropSeconds`. */
export function dropInHeight(age: number): number {
  return HELI.dropIn * (1 - smooth((age + HELI.dropLead) / HELI.dropSeconds))
}

/** The angle it has spun through `t` s after its defeat: the rate ramps up linearly, then holds. */
export function fallSpin(t: number): number {
  if (t <= 0) return 0
  if (t < HELI_FALL.spinRamp) return (HELI_FALL.spin * t * t) / (2 * HELI_FALL.spinRamp)
  return HELI_FALL.spin * (t - HELI_FALL.spinRamp / 2)
}

/**
 * Its pose at `age` s of its fight: a slow bob, a nose-down tilt that breathes and a lazy bank; without its tail rotor
 * a yaw wobble; `sinceDefeat` ≥ 0 its spin and fall (-1 while it fights).
 */
export function heliPose(out: HeliPose, age: number, tailLost: boolean, sinceDefeat: number): HeliPose {
  out.dy = Math.sin(age * 1.1) * 12 + Math.sin(age * 2.3 + 1) * 4
  out.pitch = 0.1 + Math.sin(age * 0.8) * 0.06
  out.roll = Math.sin(age * 0.55 + 1) * 0.08
  out.yaw = 0
  if (tailLost) {
    const swing = age * TAIL_LOST_WOBBLE.rate
    out.yaw += TAIL_LOST_WOBBLE.amplitude * Math.sin(swing) + 0.3 * TAIL_LOST_WOBBLE.amplitude * Math.sin(swing * 2.1 + 0.7)
    out.roll += 0.06 * Math.sin(swing * 1.3)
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
 * `tell` (0 → 1 over the boss's tell) brings it in from off the side of the frame; 1 once it has arrived. `dodge` (0 → 1) brings it in at the car.
 */
export function beamSpot(out: BeamSpot, t: number, tell = 1, dodge = 0): BeamSpot {
  out.ahead = BEAM.ahead + BEAM.aheadSwing * Math.sin(t * BEAM.swingRate) + BEAM.dodgeAhead * dodge
  out.side = BEAM.middle + BEAM.side * Math.sin(t * BEAM.sweepRate) + BEAM.tellSide * (1 - smooth(tell)) + BEAM.dodgeSide * dodge
  return out
}

/**
 * Where it hovers `age` s into its fight: ahead of the camera on the rider's heading `h`, weaving across the street.
 * `slope` is the camera's pitch as rise over run (`lookSlope()`), 0 for a level look; the framing is `frameAnchor`'s.
 */
export function anchorAt(out: Vector3, cam: Vector3, h: FlatDir, age: number, ground: HeightFunction, slope = 0): Vector3 {
  const up = Math.max(slope, 0)
  const ahead = HELI.ahead / Math.hypot(1, up)
  const side = HELI.side * Math.sin(age * HELI.weaveRate)
  frameAnchor(out, cam, h, ahead, side, HELI_FRAME, ground, Math.min(slope, 0)).y += up * ahead
  return out
}

/**
 * It climbs out of the canyon ahead of the car (#1408): never lower than `above` over the rail `lead` further along, so
 * as a climb comes within `lead` of the car it rises up the tower's face before the car does and is over the top first.
 * The floor lifts it at most `lift` over its place in the frame (`climbOutHeight`): the car still looks level at the
 * climb's foot, and on the bare floor its hub stood at the top edge of the view until the car pitched up (#2259).
 */
export const CLIMB_OUT = { lead: 200, above: 60, lift: 40 } as const

/**
 * The least height it hovers at with the car at track parameter `t` (`CLIMB_OUT`); none where the rail ahead doesn't
 * climb, so down a descent it still follows the look down (#1185).
 */
export function climbFloor(table: ArcTable, t: number): number {
  const ahead = table.y[indexAtT(table, tAtDistance(table, distanceAtT(table, t) + CLIMB_OUT.lead))]
  return ahead > table.y[indexAtT(table, t)] ? ahead + CLIMB_OUT.above : -Infinity
}

/** Its height out of the canyon: `framed` (`anchorAt`'s) raised towards the climb's `floor`, by `CLIMB_OUT.lift` at most. */
export function climbOutHeight(framed: number, floor: number): number {
  return Math.min(Math.max(framed, floor), framed + CLIMB_OUT.lift)
}

/**
 * Phase 2 on the roofs (#1408): with its hub the target and the rail turning steadily round (level 7's rooftop circuit),
 * it circles the turn's middle with the car, `ahead` of it along the rail's tangent and `into` the turn by that angle
 * (the camera looks a little into a turn), `above` the eye (under it, which keeps the hub on its mast central): the same distance from the turn's centre all the way round,
 * so it holds in the frame, its line from the car over the roofs the circuit rides over. A turn of `full` radius or
 * tighter orbits it fully, from `none` it doesn't; the turn is read over `sample` either side of the car.
 */
export const ROOF_ORBIT = { ahead: 420, into: 0.12, above: -25, sample: 60, full: 320, none: 480 } as const

/** A turn of the rail in plan: its centre, its radius and its tangent at the car (unit, the way the car goes). */
export interface TurnCircle {
  x: number
  z: number
  radius: number
  tx: number
  tz: number
}

/** The circle through the rail `ROOF_ORBIT.sample` behind the car (at `t`), at it and as far ahead, in plan. */
export function turnCircle(out: TurnCircle, table: ArcTable, t: number): TurnCircle {
  const s = distanceAtT(table, t)
  const a = indexAtT(table, tAtDistance(table, s - ROOF_ORBIT.sample))
  const b = indexAtT(table, t)
  const c = indexAtT(table, tAtDistance(table, s + ROOF_ORBIT.sample))
  const ax = table.x[a] - table.x[b], az = table.z[a] - table.z[b]
  const cx = table.x[c] - table.x[b], cz = table.z[c] - table.z[b]
  const tl = Math.hypot(cx - ax, cz - az) || 1
  out.tx = (cx - ax) / tl
  out.tz = (cz - az) / tl
  const d = 2 * (ax * cz - az * cx)
  if (Math.abs(d) < 1e-6) {
    out.radius = Infinity
    out.x = table.x[b]
    out.z = table.z[b]
    return out
  }
  const a2 = ax * ax + az * az
  const c2 = cx * cx + cz * cz
  const ux = (cz * a2 - az * c2) / d
  const uz = (ax * c2 - cx * a2) / d
  out.x = table.x[b] + ux
  out.z = table.z[b] + uz
  out.radius = Math.hypot(ux, uz)
  return out
}

/** How far it has gone over to the orbit for a turn of `radius`: 1 at `full` or tighter, 0 from `none`. */
export function orbitWeight(radius: number): number {
  return smooth((ROOF_ORBIT.none - radius) / (ROOF_ORBIT.none - ROOF_ORBIT.full))
}

/** Its place on the orbit round `turn` for the camera at `cam` (`ROOF_ORBIT`). */
export function orbitAt(out: Vector3, cam: Vector3, turn: TurnCircle): Vector3 {
  // The turn's inward side: towards its centre, across the tangent
  const side = (turn.x - cam.x) * -turn.tz + (turn.z - cam.z) * turn.tx >= 0 ? 1 : -1
  const along = Math.cos(ROOF_ORBIT.into) * ROOF_ORBIT.ahead
  const across = Math.sin(ROOF_ORBIT.into) * ROOF_ORBIT.ahead * side
  out.set(cam.x + turn.tx * along - turn.tz * across, cam.y + ROOF_ORBIT.above, cam.z + turn.tz * along + turn.tx * across)
  return out
}

/**
 * Its defeat's fall carries it on out along the rider's heading, `ahead` further by the crash, so it comes down into the
 * street in front of the rider, under the look rather than under the car (#1408).
 */
export const FALL_OUT = { ahead: 380 } as const

/** How far out it has been carried `t` s after its defeat: eased over the fall to `FALL_OUT.ahead`. */
export function fallOut(t: number): number {
  return FALL_OUT.ahead * smooth(t / 2.2)
}

/**
 * Its nose-down tilt towards a rider below it (#1408): the rotor's disc, and the hub on it, turned to the car, up to
 * `max`. `rise` is how far it is above the camera, `run` how far off in plan.
 */
export const FACE_DOWN = { max: 0.9 } as const

export function faceDown(rise: number, run: number): number {
  return Math.min(FACE_DOWN.max, Math.max(0, Math.atan2(rise, run)))
}

/** The searchlight's spot on the street for `spot`, on the rider's heading `h` from the camera. */
export function spotAt(out: Vector3, cam: Vector3, h: FlatDir, spot: BeamSpot, ground: HeightFunction): Vector3 {
  out.set(cam.x + h.x * spot.ahead - h.z * spot.side, 0, cam.z + h.z * spot.ahead + h.x * spot.side)
  out.y = ground(out.x, out.z) + 1
  return out
}
