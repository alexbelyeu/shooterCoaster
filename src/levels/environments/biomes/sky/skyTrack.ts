/**
 * Level 9's ride (#1175, from the ride kit's storyboard, `docs/RIDE-KIT.md`), pure: a v2 ride (gravity, speed zones, beats)
 * built by the ride elements' turtle (`src/track/elements/`) from Harbour Island out over the cloud sea, in world units,
 * north being -z. The storyboard, with the second each beat lands (`BEATS`):
 *
 * - **0 s, the station** on Harbour Island's east shore: GO launches it west along the harbour.
 * - **5 s, the lift hill**: round north and up a chain past the lighthouse, close on the right, to the island's north edge.
 * - **~14 s, the first drop**: over a level crest past the edge and down (60°) off it, through the cloud sea's top.
 * - **~16–17 s, the cloud deck**: a dip under the clouds into a lightning storm (a dark section with the `storm` look, #2100).
 * - **~17–18 s, the waterfall**: climbing back out north past the waterfall pouring off `FALL_ISLE`, close on the right.
 * - **~19–23 s, round west and back south** to the jump's line.
 * - **~25 s, the jump gap**: boosted off the first of the `JUMP_ISLES`, the rails broken over the gap, onto the second.
 * - **~26 s, the airtime hill**, then on south back over the island's edge.
 * - **31 s, the corkscrew round the mooring mast**: one slow roll past its head, the moored airship beyond it.
 * - **~34–40 s, the helix** down round Harbour Island's south-west as the boss arrives (40 s).
 * - **40–60 s, the finale**: a slow run east along the island's south shore, the boss ahead.
 * - **After the run, home**: round into the station.
 *
 * `skyTrack.test.ts` holds it to the beats, the drop through the cloud deck, the near misses, the jump over the gap and the
 * corkscrew at the mast.
 */
import type { RideBeat, RideMechanic, RideV2Spec, SpeedZone, SplineTrackParams } from '@/types/level'
import { createSplineCurve } from '@/track/curves/SplineCurve'
import { RideBuilder, type MarkerKind } from '@/track/elements/rideBuilder'
import { airtimeHill, bankedTurn, corkscrew, helix } from '@/track/elements/elements'
import { climbingStraight, straightTo, trimUnrolledUps } from '@/track/elements/climbing'
import { jumpGap, placeMechanics, station } from '@/track/elements/mechanicElements'
import { getTrackDimensions } from '@/track/trackDimensions'
import { RIDE_V2_DEFAULTS } from '@/track/rideV2'
import { CLOUD_Y, FALL_ISLE, JUMP_GAP, MAST, RIDE_LINE_X, STATION } from './config'

/** Level 9's structure scale. */
const SCALAR = 20
const EYE = getTrackDimensions({ scalar: SCALAR }).eyeHeight
/** Units between the turtle's control points. */
const SPACING = 60
const DEG = Math.PI / 180

/** Headings (`RideBuilder`: +z at 0, +x at a quarter turn). */
const WEST = -Math.PI / 2
const LEFT = Math.PI / 2
const RIGHT = -Math.PI / 2

/** Speeds, world units a second. */
const SPEED = { launch: 200, lift: 110, crest: 70, dip: 160, climb: 150, run: 170, jump: 350, cork: 85, helix: 170, finale: 22, brake: 40 } as const

const CORNER = 150
/** The lift: north up the lighthouse's west side (`RIDE_LINE_X`), its top over the island's north edge. */
const LIFT = { run: 700, topY: 300 } as const
/** The level crest the car tips over the drop from, slowly. */
const CREST_RUN = 2 * SPACING
/** The first drop, off the island's edge and into the cloud deck. */
const DROP = { grade: 60 * DEG, top: 40, bottom: 400 } as const
/**
 * The dip's floor under the cloud sea's top, its run there, and the dark section's edges: the storm closes in from where the
 * drop passes `enterY`, so the light changes all the way down (#2207), and lets the climb out go once it is over `stormY`.
 */
const DIP = { y: CLOUD_Y - 45, run: 4 * SPACING, enterY: CLOUD_Y + 450, stormY: CLOUD_Y + 150 } as const
/** Climbing back out of the cloud deck north past `FALL_ISLE`'s waterfall, to `y` by `past` beyond it. */
const CLIMB = { y: 130, past: 300 } as const
/** The U-turn west onto the jump's line: two left corners. */
const TURN_BACK = { radius: 200 } as const
/** The jump south over `JUMP_GAP`: its booster and ramps, and `lead` from the booster's start to the flight's middle. */
const JUMP = { booster: 10 * EYE, ramp: 12 * EYE, lead: 240 } as const
const CREST = { rise: 40, crestRadius: 160, angle: 24 * DEG } as const
/** The corkscrew round the mooring mast: its rails' height and length (one slow roll), its middle level with the mast, braked to from `slow` before it. */
const CORK = { y: 170, length: 480, slow: 3 * SPACING } as const
/**
 * The helix down round Harbour Island's south-west, from `z`, ending heading east along its south shore. Banked 20°: at 30°
 * the camera's lean held the horizon past 40° all through it, straight after the corkscrew's roll (#2177).
 */
const HELIX = { z: 680, radius: 280, turns: 1.25, drop: 60, bank: 20 * DEG } as const
/** How hard the corkscrew's and the finale's brakes slow the car (units/s²): twice the ride's gravity. */
const BRAKE_ACCEL = 2 * RIDE_V2_DEFAULTS.gravity
/** The finale's height, eased into along its straight before the first break. */
const FINALE = { y: 110 } as const
/**
 * The finale's two breakable spans (#1498): short jumps whose rails the Kite Fortress's rocks break, the first at `at[0]` of
 * the finale's straight and the second at `at[1]` (shares of its run east), each a booster, a hump built for `speed` and
 * `angle`, and its ramps.
 */
const BREAKS = { at: [0.5, 0.92], speed: 220, angle: 20 * DEG, booster: 12 * EYE, ramp: 3 * EYE } as const

/** The storyboard's beats: the second the car reaches the `nth` element of a kind, its start or (`middle`) its middle. */
const BEATS: { kind: MarkerKind; second: number; nth?: number; at?: 'middle' | 'end' }[] = [
  { kind: 'liftHill', second: 5 },
  { kind: 'corkscrew', second: 31, at: 'middle' },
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

  mechanics.push(station(b, { speed: SPEED.launch }))
  b.mark('straight', () => straightTo(b, 'x', RIDE_LINE_X + CORNER))
  corner(RIGHT)
  zone('lift', SPEED.lift, () => b.mark('liftHill', () => climbingStraight(b, LIFT.run, { rise: LIFT.topY - y(), ease: 8 * EYE })))
  // Over the top past the island's edge, slowly, then down off it into the cloud deck
  zone('lift', SPEED.crest, () => b.mark('straight', () => b.straight(CREST_RUN)))
  b.mark('straight', () => {
    const fall = y() - DIP.y - (DROP.top + DROP.bottom) * (1 - Math.cos(DROP.grade))
    b.pitch(-DROP.grade, DROP.top)
    b.straight(fall / Math.sin(DROP.grade))
    b.pitch(DROP.grade, DROP.bottom)
  })
  zone('brake', SPEED.dip, () => b.mark('straight', () => b.straight(DIP.run)))
  // Out of the storm, north past the waterfall pouring off FALL_ISLE on the right
  zone('lift', SPEED.climb, () => b.mark('straight', () => straightTo(b, 'z', FALL_ISLE.z - CLIMB.past, { rise: CLIMB.y - y(), ease: 24 * EYE })))
  zone('brake', SPEED.run, () => {
    corner(LEFT, { radius: TURN_BACK.radius })
    b.mark('straight', () => straightTo(b, 'x', JUMP_GAP.x + TURN_BACK.radius))
    corner(LEFT, { radius: TURN_BACK.radius })
    b.mark('straight', () => straightTo(b, 'z', JUMP_GAP.z - JUMP.lead))
  })
  mechanics.push(jumpGap(b, { speed: SPEED.jump, booster: JUMP.booster, ramp: JUMP.ramp }))
  zone('lift', SPEED.run, () => b.mark('straight', () => b.straight(2 * SPACING)))
  airtimeHill(b, CREST)
  zone('lift', SPEED.run, () => b.mark('straight', () => straightTo(b, 'z', MAST.z - CORK.length / 2 - CORK.slow, { rise: CORK.y - y(), ease: 8 * EYE })))
  // Round the mooring mast on the right, the airship moored beyond it
  zone('brake', SPEED.cork, () => {
    b.mark('straight', () => b.straight(CORK.slow))
    corkscrew(b, { length: CORK.length })
  }, BRAKE_ACCEL)
  zone('lift', SPEED.helix, () => {
    b.mark('straight', () => straightTo(b, 'z', HELIX.z))
    helix(b, { radius: HELIX.radius, turns: HELIX.turns, drop: HELIX.drop, bank: HELIX.bank, hand: 1 })
  })
  const home = STATION.x + 4 * SPACING
  const finaleFrom = b.position.x
  BREAKS.at.forEach((share, i) => {
    const lip = finaleFrom + share * (home - finaleFrom)
    zone('brake', SPEED.finale, () => b.mark('straight', () => straightTo(b, 'x', lip, i === 0 ? { rise: FINALE.y - y(), ease: 10 * EYE } : {})), BRAKE_ACCEL)
    mechanics.push(jumpGap(b, { speed: BREAKS.speed, angle: BREAKS.angle, booster: BREAKS.booster, ramp: BREAKS.ramp, breakable: true }))
  })
  zone('brake', SPEED.finale, () => b.mark('straight', () => straightTo(b, 'x', home)), BRAKE_ACCEL)
  zone('brake', SPEED.brake, () => {
    corner(LEFT, { rise: (STATION.y - y()) / 2 })
    b.mark('straight', () => straightTo(b, 'z', STATION.z + CORNER, { rise: STATION.y - y(), ease: 4 * EYE }))
    corner(LEFT)
  }, BRAKE_ACCEL)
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
  // The dip under the cloud sea's top rides through a storm (#1175, #2100): the dark-section mechanism with the `storm` look, from
  // the drop's first control point under `DIP.enterY` to the last under `DIP.stormY`, closing in and opening out over a quarter of the
  // stretch under `DIP.stormY` each way, so it is full wherever the eye is under the cloud top.
  const under = points.flatMap((p, i) => (p.y < DIP.stormY ? [i] : []))
  let enter = under[0]
  while (points[enter - 1].y < DIP.enterY) enter--
  const storm = { from: share(enter - 1), to: share(under[under.length - 1] + 1) }
  const darkSections = [{ ...storm, ramp: (storm.to - share(under[0] - 1)) / 4, flashReach: 100, look: 'storm' as const }]
  return {
    curve: 'spline',
    controlPoints: points,
    scalar: SCALAR,
    ride: 'v2',
    rideV2,
    mechanics: placeMechanics(curve, ride.mechanics),
    darkSections,
    color1: 0xf4ede0,
    color2: 0xc8423a,
  }
}

export const SKY_TRACK: SplineTrackParams = buildSkyTrack()
