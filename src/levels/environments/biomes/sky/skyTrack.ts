/**
 * Level 9's first ride (#1172; the full storyboard is #1175), pure: a v2 ride (gravity, speed zones, beats) built by the
 * ride elements' turtle (`src/track/elements/`) from Harbour Island out over the cloud sea, in world units, north being -z.
 *
 * - **0 s, the station** on Harbour Island's turf: GO launches it west along the harbour.
 * - **5 s, the lift hill**: round north and up a chain along the island's west side, the lighthouse on the right.
 * - **the first drop**: over a level crest at the island's north edge and down (60°) off it, towards the cloud sea.
 * - **the island run**: north between the floating islands, round east, an airtime crest, round south.
 * - **~40 s, the helix** down round the east islands as the boss arrives.
 * - **40–60 s, the finale**: a slow run west back towards the harbour, the boss ahead.
 * - **After the run, home**: round into the station.
 *
 * `skyTrack.test.ts` holds it to the beats, the drop off the island and its clearances.
 */
import type { RideBeat, RideMechanic, RideV2Spec, SpeedZone, SplineTrackParams } from '@/types/level'
import { createSplineCurve } from '@/track/curves/SplineCurve'
import { RideBuilder, type MarkerKind } from '@/track/elements/rideBuilder'
import { airtimeHill, bankedTurn, helix } from '@/track/elements/elements'
import { climbingStraight, straightTo, trimUnrolledUps } from '@/track/elements/climbing'
import { placeMechanics, station } from '@/track/elements/mechanicElements'
import { getTrackDimensions } from '@/track/trackDimensions'
import { RIDE_V2_DEFAULTS } from '@/track/rideV2'
import { HARBOUR } from './config'

/** Level 9's structure scale. */
const SCALAR = 20
const EYE = getTrackDimensions({ scalar: SCALAR }).eyeHeight
/** Units between the turtle's control points. */
const SPACING = 60
const DEG = Math.PI / 180

/** Headings (`RideBuilder`: +z at 0, +x at a quarter turn). */
const WEST = -Math.PI / 2
const NORTH = Math.PI
const EAST = Math.PI / 2
const LEFT = Math.PI / 2
const RIGHT = -Math.PI / 2

/** Speeds, world units a second. */
const SPEED = { launch: 200, lift: 110, crest: 70, run: 170, helix: 190, finale: 45, brake: 40 } as const

const CORNER = 150
/** The station on Harbour Island's south-east turf, heading west. */
export const STATION = { x: 200, y: HARBOUR.top + 12, z: 560 } as const
/** Where the station's straight turns north onto the lift. */
const LIFT_X = -280
/** The lift: north up the island's west side to the crest at its north edge. */
const LIFT = { run: 560, topY: 400 } as const
/** The level crest the car tips over the drop from, slowly. */
const CREST_RUN = 2 * SPACING
/** The first drop off the island's edge, down to the island run's height over the cloud sea. */
const DROP = { grade: 60 * DEG, top: 40, bottom: 140, floor: 40 } as const
/** North between the islands, then round east. */
const NORTH_RUN = { toZ: -1500 } as const
const EAST_RUN = { toX: 1500 } as const
const CREST = { rise: 40, crestRadius: 160, angle: 24 * DEG } as const
/** South down the east side to the helix. */
const SOUTH_RUN = { toZ: -500 } as const
const HELIX = { radius: 220, turns: 1.25, climb: 80, bank: 30 * DEG } as const
/** The finale's height, eased into along its straight. */
const FINALE = { y: 110 } as const

/** The storyboard's beats: the second the car reaches the `nth` element of a kind, its start or (`middle`) its middle. */
const BEATS: { kind: MarkerKind; second: number; nth?: number; at?: 'middle' | 'end' }[] = [
  { kind: 'liftHill', second: 5 },
  { kind: 'airtimeHill', second: 26, at: 'middle' },
  { kind: 'helix', second: 40, at: 'end' },
]

export interface SkyRide {
  points: RideBuilder['points']
  markers: RideBuilder['markers']
  mechanics: RideMechanic[]
  zones: { kind: SpeedZone['kind']; from: number; to: number; speed: number; accel?: number }[]
}

export function buildSkyRide(): SkyRide {
  const b = new RideBuilder({ ...STATION, heading: WEST, eyeHeight: EYE, spacing: SPACING })
  const mechanics: RideMechanic[] = []
  const zones: SkyRide['zones'] = []
  const zone = (kind: SpeedZone['kind'], speed: number, build: () => void, accel?: number) => {
    const from = b.points.length - 1
    build()
    zones.push({ kind, from, to: b.points.length - 1, speed, ...(accel ? { accel } : {}) })
  }
  const y = () => b.position.y
  const corner = (angle: number, { rise = 0, radius = CORNER, bank = 25 * DEG } = {}) =>
    bankedTurn(b, { angle, radius, rise, bank, ease: 3 * EYE })
  /** The turn (positive left) from the car's heading onto `want`. */
  const onto = (want: number) => {
    const now = Math.atan2(b.forward.x, b.forward.z)
    return Math.atan2(Math.sin(want - now), Math.cos(want - now))
  }

  mechanics.push(station(b, { speed: SPEED.launch }))
  b.mark('straight', () => straightTo(b, 'x', LIFT_X + CORNER))
  corner(onto(NORTH))
  zone('lift', SPEED.lift, () => b.mark('liftHill', () => climbingStraight(b, LIFT.run, { rise: LIFT.topY - y(), ease: 8 * EYE })))
  // Over the top at the island's edge, slowly, then down off it towards the cloud sea
  zone('lift', SPEED.crest, () => b.mark('straight', () => b.straight(CREST_RUN)))
  b.mark('straight', () => {
    const fall = y() - DROP.floor - (DROP.top + DROP.bottom) * (1 - Math.cos(DROP.grade))
    b.pitch(-DROP.grade, DROP.top)
    b.straight(fall / Math.sin(DROP.grade))
    b.pitch(DROP.grade, DROP.bottom)
  })
  zone('brake', SPEED.run, () => {
    b.mark('straight', () => straightTo(b, 'z', NORTH_RUN.toZ + 2 * CORNER))
    corner(onto(EAST), { radius: 2 * CORNER })
  })
  zone('lift', SPEED.run, () => b.mark('straight', () => straightTo(b, 'x', EAST_RUN.toX - 2 * CORNER - 400)))
  airtimeHill(b, CREST)
  zone('lift', SPEED.run, () => {
    b.mark('straight', () => straightTo(b, 'x', EAST_RUN.toX - CORNER))
    corner(RIGHT)
    b.mark('straight', () => straightTo(b, 'z', SOUTH_RUN.toZ))
  })
  zone('lift', SPEED.helix, () => helix(b, { radius: HELIX.radius, turns: HELIX.turns, drop: -HELIX.climb, bank: HELIX.bank, hand: -1 }))
  const home = STATION.x + 2 * SPACING
  zone('brake', SPEED.finale, () => b.mark('straight', () => straightTo(b, 'x', home + 2 * CORNER, { rise: FINALE.y - y(), ease: 10 * EYE })))
  zone('brake', SPEED.brake, () => corner(LEFT))
  b.mark('straight', () => straightTo(b, 'z', STATION.z - CORNER, { rise: STATION.y - y(), ease: 4 * EYE }))
  corner(RIGHT)
  b.mark('straight', () => straightTo(b, 'x', STATION.x + SPACING))
  return { points: b.points, markers: b.markers, mechanics, zones }
}

/** The ride's v2 spec, mechanics and the storyboard's beats placed on the built track. */
export function buildSkyTrack(): SplineTrackParams {
  const ride = buildSkyRide()
  const points = trimUnrolledUps(ride.points)
  const curve = createSplineCurve(points)
  const share = (i: number) => curve.knotT(i)
  const zones: SpeedZone[] = ride.zones.map((z) => ({ ...z, from: share(z.from), to: share(z.to) }))
  const beats: RideBeat[] = BEATS.map(({ kind, second, nth = 0, at }) => {
    const m = ride.markers.filter((k) => k.kind === kind)[nth]
    if (!m) throw new Error(`sky ride: no ${kind} for its beat`)
    return { at: share(at === 'end' ? m.to : at === 'middle' ? Math.round((m.from + m.to) / 2) : m.from), second }
  })
  const rideV2: RideV2Spec = { zones, beats, drag: RIDE_V2_DEFAULTS.drag / 2 }
  return {
    curve: 'spline',
    controlPoints: points,
    scalar: SCALAR,
    ride: 'v2',
    rideV2,
    mechanics: placeMechanics(curve, ride.mechanics),
    color1: 0xf4ede0,
    color2: 0xc8423a,
  }
}

export const SKY_TRACK: SplineTrackParams = buildSkyTrack()
