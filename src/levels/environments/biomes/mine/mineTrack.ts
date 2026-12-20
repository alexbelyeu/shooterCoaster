/**
 * Level 10's ride (#1341, from the brief `docs/levels/level10.md`): a runaway mine train in the dark, a v2 ride (gravity,
 * speed zones, beats) built by the ride elements' turtle (`src/track/elements/`) through the cave hall, north being -z.
 * The storyboard, with the second each moment lands (`STORYBOARD`):
 *
 * - **0–5 s, the lamp room**: the station on the timber landing at the hall's south, its lanterns lit (the run's one warm
 *   room), GO launches it west and round north onto the chain.
 * - **5 s, the lift** up the trestle, under the headframe's wheel.
 * - **8 s, the shaft**: over the crest and 70° down the shaft between the headframe's legs, into the dark.
 * - **~11–20 s, the drift**: runaway swerves north through a narrow drift, riding dark (`darkSections`, Echo, #1410, dark from here to the run's end), its timber sets close round the car, with a
 *   side rail beside the track for ~6 s (`config.ts` `SIDE_RAIL`, the skeleton miners' race, #1339).
 * - **21 s, the cavern**: the drift opens east into the unlit cavern, where the Ghost Shift clocks on (#1411, `ghostShift.ts`), and the car crosses
 *   it low over the lake on a trestle, south-east, in under 15 s.
 * - **34 s, the geode straight**: round east onto a straight at the Singing Geode on the spire (`SPIRE`, #1413), framed in
 *   the windscreen, the straight running tangent to the helix round it.
 * - **38–50 s, the helix** round the geode for the Wyrm's first phase (the boss arrives at 40 s).
 * - **50–56 s, the coil**: the helix's last turns, kept plain for the Wyrm's coils (#1414), its clearance round the rails
 *   wider than the drift's (`config.ts` `COIL_CLEARANCE`).
 * - **56 s, the brake run**: south off the helix as the run ends on the fight, then (after the run) home west to the station.
 *
 * `mineTrack.test.ts` holds it to the storyboard's seconds, the shaft's pitch and its clearances.
 */
import type { RideBeat, RideMechanic, RideV2Spec, SpeedZone, SplineTrackParams } from '@/types/level'
import { createSplineCurve } from '@/track/curves/SplineCurve'
import { RideBuilder } from '@/track/elements/rideBuilder'
import { bankedTurn, helix } from '@/track/elements/elements'
import { climbingStraight, straightTo, trimUnrolledUps } from '@/track/elements/climbing'
import { placeMechanics, station } from '@/track/elements/mechanicElements'
import { getTrackDimensions } from '@/track/trackDimensions'
import { RIDE_V2_DEFAULTS } from '@/track/rideV2'
import { FLOOR_Y, HEADFRAME, SPIRE } from './config'

const SCALAR = 20
const EYE = getTrackDimensions({ scalar: SCALAR }).eyeHeight
/** Units between the turtle's control points. */
const SPACING = 60
const DEG = Math.PI / 180

/** Headings (`RideBuilder`: +z at 0, +x at a quarter turn). */
const WEST = -Math.PI / 2
const NORTH = Math.PI
const EAST = Math.PI / 2
const RIGHT = -Math.PI / 2

/** Speeds, world units a second. */
const SPEED = { launch: 200, lift: 150, crest: 70, run: 170, helix: 160, brake: 45 } as const

const CORNER = 150
/** The station in the lamp room on the timber landing at the hall's south, heading west. */
export const STATION = { x: 200, y: FLOOR_Y + 24, z: 1250 } as const
/** The lift: north up the trestle from `fromZ`, its crest just short of the headframe, whose wheel hangs over the shaft. */
const LIFT = { x: HEADFRAME.x, fromZ: HEADFRAME.z + 460, run: 340, topY: 420 } as const
/** The level crest the train tips over the shaft from, slowly. */
const CREST_RUN = 40
/** The plunge down the shaft to the drift's height over the cave floor. */
const DROP = { grade: 70 * DEG, top: 40, bottom: 150, floor: FLOOR_Y + 18 } as const
/** The drift's swerves: each S a turn one way, twice as far back and the first again (it ends on its line). */
const SWERVE = { angle: 28 * DEG, radius: 300, bank: 22 * DEG } as const
/** The drift's straight runs between its swerves, then the turn east into the cavern at `toZ`. */
const DRIFT = { lead: 60, between: 220, toZ: -1150, open: 150 * DEG, openRadius: 300 } as const
/** The crossing's turn east onto the geode straight. */
const ONTO_GEODE = { radius: 400 } as const
/** The helix round the spire: the Wyrm's first phase, then its last turns (the coil); the car keeps the spire on its right. */
const HELIX = { radius: 320, bank: 28 * DEG, first: { climb: 110 }, coil: { turns: 0.47, climb: 30 } } as const
/**
 * The jog off the geode straight onto the helix: a left turn of `JOG_ANGLE` on `radius` puts the car on the helix's circle
 * heading round it, so the straight before it can point dead at the spire (cos a = r / (R + r)).
 */
const JOG = { radius: 300 } as const
const JOG_ANGLE = Math.acos(JOG.radius / (HELIX.radius + JOG.radius))
/** The helix's turns: from the jog's heading round to south on the spire's east side (the brake run's), and once more. */
const HELIX_TURNS = (EAST + JOG_ANGLE) / (2 * Math.PI) + 1

/** The storyboard's moments, each a control point of the built ride. */
export type MineMoment = 'lift' | 'shaft' | 'drift' | 'cavern' | 'geode' | 'helix' | 'coil' | 'brake'

/** The second each moment lands; the beats the ride is solved to are `BEATS`, the rest land where the ride puts them. */
export const STORYBOARD: Record<MineMoment, number> = { lift: 5, shaft: 8, drift: 10, cavern: 21, geode: 34, helix: 38, coil: 50, brake: 56 }
const BEATS: MineMoment[] = ['lift', 'shaft', 'cavern', 'geode', 'helix', 'coil', 'brake']

export interface MineRide {
  points: RideBuilder['points']
  markers: RideBuilder['markers']
  mechanics: RideMechanic[]
  zones: { kind: SpeedZone['kind']; from: number; to: number; speed: number; accel?: number }[]
  moments: Record<MineMoment, number>
  /** The drift's points, from the shaft's foot to where it opens into the cavern: the run's first dark (#1410). */
  drift: { from: number; to: number }
}

export function buildMineRide(): MineRide {
  const b = new RideBuilder({ ...STATION, heading: WEST, eyeHeight: EYE, spacing: SPACING })
  const mechanics: RideMechanic[] = []
  const zones: MineRide['zones'] = []
  const moments = {} as Record<MineMoment, number>
  const here = () => b.points.length - 1
  const moment = (m: MineMoment) => {
    moments[m] = here()
  }
  const zone = (kind: SpeedZone['kind'], speed: number, build: () => void) => {
    const from = here()
    build()
    zones.push({ kind, from, to: here(), speed })
  }
  const y = () => b.position.y
  const corner = (angle: number, { radius = CORNER, bank = 25 * DEG } = {}) => bankedTurn(b, { angle, radius, bank })
  const swerve = (hand: 1 | -1) => {
    const { angle, radius, bank } = SWERVE
    for (const k of [1, -2, 1]) bankedTurn(b, { angle: hand * k * angle, radius, bank })
  }

  mechanics.push(station(b, { speed: SPEED.launch }))
  b.mark('straight', () => straightTo(b, 'x', LIFT.x + CORNER))
  corner(RIGHT)
  b.mark('straight', () => straightTo(b, 'z', LIFT.fromZ))
  moment('lift')
  zone('lift', SPEED.lift, () => b.mark('liftHill', () => climbingStraight(b, LIFT.run, { rise: LIFT.topY - y(), ease: 6 * EYE })))
  zone('lift', SPEED.crest, () => b.mark('straight', () => b.straight(CREST_RUN)))
  moment('shaft')
  b.mark('straight', () => {
    const fall = y() - DROP.floor - (DROP.top + DROP.bottom) * (1 - Math.cos(DROP.grade))
    b.pitch(-DROP.grade, DROP.top)
    b.straight(fall / Math.sin(DROP.grade))
    b.pitch(DROP.grade, DROP.bottom)
  })
  const driftFrom = here()
  zone('brake', SPEED.run, () => {
    b.mark('straight', () => b.straight(DRIFT.lead))
    moment('drift')
    swerve(1)
    b.mark('straight', () => b.straight(DRIFT.between))
    swerve(-1)
    b.mark('straight', () => straightTo(b, 'z', DRIFT.toZ))
  })
  zone('lift', SPEED.run, () => {
    // The drift opens east into the cavern half way round, and the crossing runs south-east over the lake: its length
    // puts the turn onto the geode on the tangent line to the helix's north side.
    const open = b.points.length
    corner(-DRIFT.open, { radius: DRIFT.openRadius })
    moments.cavern = Math.round((open + here()) / 2)
    const lineZ = SPIRE.z
    const onto = EAST - (NORTH - DRIFT.open)
    const along = Math.cos(NORTH - DRIFT.open)
    const turnZ = ONTO_GEODE.radius * (Math.sin(EAST) - Math.sin(NORTH - DRIFT.open))
    b.mark('straight', () => b.straight((lineZ - b.position.z - turnZ) / along))
    corner(onto, { radius: ONTO_GEODE.radius })
    moment('geode')
    b.mark('straight', () => straightTo(b, 'x', SPIRE.x - (HELIX.radius + JOG.radius) * Math.sin(JOG_ANGLE)))
  })
  zone('lift', SPEED.helix, () => {
    corner(JOG_ANGLE, { radius: JOG.radius })
    moment('helix')
    helix(b, { radius: HELIX.radius, turns: HELIX_TURNS - HELIX.coil.turns, drop: -HELIX.first.climb, bank: HELIX.bank, hand: -1 })
    moment('coil')
    helix(b, { radius: HELIX.radius, turns: HELIX.coil.turns, drop: -HELIX.coil.climb, bank: HELIX.bank, hand: -1 })
  })
  moment('brake')
  zone('brake', SPEED.brake, () => b.mark('straight', () => straightTo(b, 'z', STATION.z - CORNER, { rise: STATION.y - y(), ease: 8 * EYE })))
  corner(RIGHT)
  b.mark('straight', () => straightTo(b, 'x', STATION.x + SPACING))
  return { points: b.points, markers: b.markers, mechanics, zones, moments, drift: { from: driftFrom, to: moments.cavern } }
}

/** The ride's v2 spec, mechanics and the storyboard's beats placed on the built track. */
export function buildMineTrack(): SplineTrackParams {
  const ride = buildMineRide()
  const points = trimUnrolledUps(ride.points)
  const curve = createSplineCurve(points)
  const share = (i: number) => curve.knotT(i)
  const zones: SpeedZone[] = ride.zones.map((z) => ({ ...z, from: share(z.from), to: share(z.to) }))
  const beats: RideBeat[] = BEATS.map((m) => ({ at: share(ride.moments[m]), second: STORYBOARD[m] }))
  const rideV2: RideV2Spec = { zones, beats, drag: RIDE_V2_DEFAULTS.drag / 2 }
  // Dark from the drift's foot to the run's end (#1410, Echo: a shot pings and shows the bats; the cavern beyond is unlit,
  // the Ghost Shift's, #1411), the light going over the drift's first eighth and coming back on the way home to the station.
  // Dark for most of the run, so the muzzle flash's light fades over 0.8 s, not the default pop that strobed the floor (#2029).
  const from = share(ride.drift.from)
  const darkSections = [{ from, to: 1, ramp: (share(ride.drift.to) - from) / 8, flashReach: 300, flashFade: 0.8 }]
  return {
    curve: 'spline',
    controlPoints: points,
    scalar: SCALAR,
    ride: 'v2',
    rideV2,
    mechanics: placeMechanics(curve, ride.mechanics),
    darkSections,
    // The helix's last turns, which the Wyrm's coils wrap (#1414)
    coil: { from: share(ride.moments.coil), to: share(ride.moments.brake) },
    // Weathered timber ties, rust-red rails
    color1: 0x8a6a48,
    color2: 0xb8432a,
  }
}

export const MINE_TRACK: SplineTrackParams = buildMineTrack()
