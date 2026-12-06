/**
 * Level 7's ride (#871, from the ride kit's storyboard, `docs/RIDE-KIT.md`), pure: a v2 ride (gravity, speed zones, beats)
 * built by the ride elements' turtle (`src/track/elements/`) down Neon Metropolis's streets (`STREET_GRID`: their centre
 * lines lie at odd multiples of 120), in world units, north being -z. The storyboard, with the second each beat lands
 * (`BEATS`):
 *
 * - **0 s, the station** on the avenue south of the centre: GO launches it east between the neon signs.
 * - **5–13 s, the lift hill**: round north and up a chain beside the lift tower's face, drones alongside.
 * - **15 s, the first drop**: round east at the top and down (66°) between the two drop towers into the street below.
 * - **20.5 s, the head-chopper**: north under the elevated highway's deck (`highwayLayout.ts`), the near miss.
 * - **26 s, the airtime crest** west along the north side, the hero tower ahead: Grid Down (#1406, `grid.ts`), a substation
 *   down the street ahead arcs and the city's power fails in a front that rolls past the car; the enemies are the lights left.
 * - **31–40 s, the helix**: a climbing turn and a quarter round the hero tower; it comes out as the helicopter arrives (40 s).
 * - **40–46 s, the face-off**: a slow run south down the west avenue, so the helicopter hovering over the street ahead
 *   stays in the canyon's view (a corner puts it behind the towers).
 * - **46–51 s, the climb** (#1407): a chain lift up the climb tower's face, nose to the sky, out of the canyon.
 * - **51–60 s, the rooftop circuit**: a banked turn round, just over the roofs, the whole skyline round it and the
 *   helicopter in the open sky over its middle; it comes round under its own start, a little lower.
 * - **After the run, home**: down the avenue and round the corner into the station.
 *
 * `cityTrack.test.ts` holds it to the beats and to its clearances (the towers, the hero tower, the highway, the climb
 * tower's face, the roofs under the circuit, itself).
 */
import type { RideBeat, RideMechanic, RideV2Spec, SpeedZone, SplineTrackParams } from '@/types/level'
import { createSplineCurve } from '@/track/curves/SplineCurve'
import { RideBuilder, type MarkerKind } from '@/track/elements/rideBuilder'
import { airtimeHill, bankedTurn, helix } from '@/track/elements/elements'
import { headChopper } from '@/track/elements/headChopper'
import { straightTo, trimUnrolledUps } from '@/track/elements/climbing'
import { placeMechanics, station } from '@/track/elements/mechanicElements'
import { getTrackDimensions } from '@/track/trackDimensions'
import { RIDE_V2_DEFAULTS } from '@/track/rideV2'
import { LANDMARK_SITE } from './config'
import { DECK, HIGHWAY } from './highwayLayout'

/** Level 7's structure scale. */
const SCALAR = 20
const EYE = getTrackDimensions({ scalar: SCALAR }).eyeHeight
/** Units between the turtle's control points. */
const SPACING = 60
const DEG = Math.PI / 180

/** Headings (`RideBuilder`: +z at 0, +x at a quarter turn). */
const EAST = Math.PI / 2
/** A left turn (positive) or a right one, a quarter round on a street corner. */
const LEFT = Math.PI / 2
const RIGHT = -Math.PI / 2

/** Speeds, world units a second. */
const SPEED = { launch: 230, lift: 95, crest: 75, street: 170, helix: 200, run: 55, circuit: 150, home: 120, brake: 50 } as const

/** A street corner's radius: a quarter turn from one street's centre line onto the cross street's. */
const CORNER = 120
const STATION = { x: -840, y: 12, z: 600 } as const
/** The lift: north up the street beside the lift tower, to the crest. */
const LIFT = { x: -120, toZ: -360, topY: 300 } as const
/**
 * The first drop: east along the top to `edge`, then down the street between the drop towers to the head-chopper's height at
 * `grade`, pitched over the edge slowly (`top`) and out at the bottom on a wider radius, the car being fast by then.
 */
const DROP = { edge: 120, grade: 62 * DEG, top: 35, bottom: 100 } as const
/** The street ridden under the elevated highway (north along x = 600, under the deck at its end). */
const CROSSING = { x: 600, toZ: HIGHWAY.from.z } as const
const RAIL = headChopper(
  {
    min: { x: HIGHWAY.from.x, y: HIGHWAY.deck - DECK.thickness, z: HIGHWAY.from.z - DECK.width / 2 },
    max: { x: HIGHWAY.to.x, y: HIGHWAY.deck + DECK.parapet, z: HIGHWAY.from.z + DECK.width / 2 },
  },
  { x: 0, y: -1, z: 0 },
  { eyeHeight: EYE, clearance: 2, gap: EYE },
).rail
/** The airtime crest, west along the north side. */
const CREST = { fromX: 240, rise: 40, crestRadius: 160, angle: 28 * DEG } as const
/** The helix: a climbing turn and a quarter round the hero tower, entered on its north side heading west. */
const HELIX = { radius: 240, turns: 1.25, climb: 110, bank: 30 * DEG } as const
/** The face-off: south down the west avenue from the helix to the foot of the climb, coming down to this height. */
const RUN = { toZ: -310, y: 90 } as const
/**
 * The climb: on up the avenue beside the climb tower's face (`RIDE_TOWERS`), pitched up to `grade` on `bottom` and over
 * the top on `top`, to the circuit's height.
 */
const CLIMB = { grade: 70 * DEG, bottom: 60, top: 80, topY: 400 } as const
/**
 * The rooftop circuit, `ahead` down the avenue from the top of the climb: once round to the left, east of the avenue,
 * coming down `drop` to pass under its own start. Any closer and its way back passes through the climb. Its steady turn
 * and the straights either side of the climb take a point every `spacing`, twice the ride's: the shipped ride's bytes
 * (`budgets.json` total JS).
 */
const CIRCUIT = { ahead: 120, radius: 240, drop: 120, bank: 25 * DEG, spacing: 2 * SPACING } as const
/** Home after the run: down the avenue to the station's street, at this height. */
const HOME = { y: 24 } as const

/** The storyboard's beats: the second the car reaches the `nth` element of a kind, its start or (`middle`) its middle. */
const BEATS: { kind: MarkerKind; second: number; nth?: number; at?: 'middle' | 'end' }[] = [
  { kind: 'liftHill', second: 5 },
  { kind: 'airtimeHill', second: 26, at: 'middle' },
  { kind: 'helix', second: 40, at: 'end' },
  { kind: 'liftHill', second: 46, nth: 1 },
  { kind: 'helix', second: 51, nth: 1 },
  { kind: 'helix', second: 60, nth: 1, at: 'end' },
]

export interface CityRide {
  points: RideBuilder['points']
  markers: RideBuilder['markers']
  mechanics: RideMechanic[]
  zones: { kind: SpeedZone['kind']; from: number; to: number; speed: number; accel?: number }[]
}

export function buildCityRide(): CityRide {
  const b = new RideBuilder({ ...STATION, heading: EAST, eyeHeight: EYE, spacing: SPACING })
  const mechanics: RideMechanic[] = []
  const zones: CityRide['zones'] = []
  const zone = (kind: SpeedZone['kind'], speed: number, build: () => void, accel?: number) => {
    const from = b.points.length - 1
    build()
    zones.push({ kind, from, to: b.points.length - 1, speed, ...(accel ? { accel } : {}) })
  }
  const y = () => b.position.y
  const corner = (angle: number, rise = 0, radius = CORNER, bank = 25 * DEG) => bankedTurn(b, { angle, radius, rise, bank, ease: 3 * EYE })

  mechanics.push(station(b, { speed: SPEED.launch }))
  b.mark('straight', () => straightTo(b, 'x', LIFT.x - CORNER))
  corner(LEFT)
  zone('lift', SPEED.lift, () => b.mark('liftHill', () => straightTo(b, 'z', LIFT.toZ + CORNER, { rise: LIFT.topY - y(), ease: 8 * EYE })))
  zone('lift', SPEED.crest, () => corner(RIGHT, 0, CORNER, 15 * DEG))
  b.mark('straight', () => {
    straightTo(b, 'x', DROP.edge)
    const fall = y() - RAIL.y - (DROP.top + DROP.bottom) * (1 - Math.cos(DROP.grade))
    b.pitch(-DROP.grade, DROP.top)
    b.straight(fall / Math.sin(DROP.grade))
    b.pitch(DROP.grade, DROP.bottom)
  })
  zone('brake', SPEED.street, () => {
    b.mark('straight', () => straightTo(b, 'x', CROSSING.x - CORNER))
    corner(LEFT)
    b.mark('straight', () => straightTo(b, 'z', CROSSING.toZ + 4 * EYE))
    b.mark('headChopper', () => straightTo(b, 'z', CROSSING.toZ))
  })
  zone('lift', SPEED.street, () => {
    corner(LEFT)
    b.mark('straight', () => straightTo(b, 'x', CREST.fromX))
  })
  airtimeHill(b, CREST)
  zone('lift', SPEED.helix, () => {
    b.mark('straight', () => straightTo(b, 'x', LANDMARK_SITE.x))
    helix(b, { radius: HELIX.radius, turns: HELIX.turns, drop: -HELIX.climb, bank: HELIX.bank, hand: 1 })
  })
  zone('brake', SPEED.run, () =>
    b.spaced(CIRCUIT.spacing, () => b.mark('straight', () => straightTo(b, 'z', RUN.toZ, { rise: RUN.y - y(), ease: 10 * EYE }))),
  )
  zone('lift', SPEED.lift, () =>
    b.mark('liftHill', () => {
      const steep = CLIMB.topY - y() - (CLIMB.bottom + CLIMB.top) * (1 - Math.cos(CLIMB.grade))
      b.pitch(CLIMB.grade, CLIMB.bottom)
      b.straight(steep / Math.sin(CLIMB.grade))
      b.pitch(-CLIMB.grade, CLIMB.top)
    }),
  )
  zone('launch', SPEED.circuit, () => {
    b.mark('straight', () => b.straight(CIRCUIT.ahead))
    b.spaced(CIRCUIT.spacing, () => helix(b, { radius: CIRCUIT.radius, turns: 1, drop: CIRCUIT.drop, bank: CIRCUIT.bank, hand: 1 }))
  })
  zone('brake', SPEED.home, () =>
    b.spaced(CIRCUIT.spacing, () => b.mark('straight', () => straightTo(b, 'z', STATION.z - CORNER, { rise: HOME.y - y(), ease: 10 * EYE }))),
  )
  zone('brake', SPEED.brake, () => corner(LEFT))
  b.mark('straight', () => straightTo(b, 'x', STATION.x - SPACING, { rise: STATION.y - y(), ease: 2 * EYE }))
  return { points: b.points, markers: b.markers, mechanics, zones }
}

/** The ride's v2 spec, mechanics and the storyboard's beats placed on the built track. */
export function buildCityTrack(): SplineTrackParams {
  const ride = buildCityRide()
  const points = trimUnrolledUps(ride.points)
  const curve = createSplineCurve(points)
  const share = (i: number) => curve.knotT(i)
  const zones: SpeedZone[] = ride.zones.map((z) => ({ ...z, from: share(z.from), to: share(z.to) }))
  const beats: RideBeat[] = BEATS.map(({ kind, second, nth = 0, at }) => {
    const m = ride.markers.filter((k) => k.kind === kind)[nth]
    if (!m) throw new Error(`city ride: no ${kind} for its beat`)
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
    color1: 0xff3fb4,
    color2: 0x2ee6ff,
    glow: 0.6,
  }
}

export const CITY_TRACK: SplineTrackParams = buildCityTrack()
