/**
 * Level 8's ride (#1009, from the ride kit's storyboard, `docs/RIDE-KIT.md`), pure: a v2 ride (gravity, speed zones, beats)
 * built by the ride elements' turtle (`src/track/elements/`) through Jungle Ruins' valleys, in world units, north being -z.
 * The temple stands on its terrace far to the north-east (`TEMPLE`), the waterfall right of it (`FALLS`). The storyboard,
 * with the second each beat lands (`BEATS`):
 *
 * - **0 s, the station** south of the clearing: GO launches it west under the canopy.
 * - **5 s, the lift hill**: round onto the temple and up a chain on the clearing's west side, straight at it, over the
 *   treetops.
 * - **~15 s, the first drop**: over a level crest and down (65°) with the temple dead ahead and the waterfall right of
 *   it, to the valley's run along the hillsides.
 * - **~14–22 s, the approach**: left at the drop's foot, down through the hills to the temple's terrace and round right
 *   onto the line of its passage (`PASSAGE`).
 * - **22–26 s, the dark ride** (#1238): slowly through the temple's bottom tier in the dark, spiders on its walls, out of
 *   the east door at 26 s.
 * - **~27–29 s, behind the waterfall** (#1224): round right onto the chord behind its curtain, then the airtime crest in
 *   front of it.
 * - **~30 s, the jump gap**: round south down the east valley and boosted over the ravine cut across it (`RAVINE`), the
 *   rails broken over the gorge (#1181).
 * - **~33–40 s, the helix**: on south, then a climbing turn and a quarter out of it as the boss arrives (40 s).
 * - **40–60 s, the finale**: a slow run west over the jungle, one long straight, the boss ahead for the fight; with its eyes
 *   broken it lays its head across the straight's end and the car rides into its mouth (#1419, `guardianThroat.ts`), the
 *   brake corner straight after its heart.
 * - **After the run, home**: round into the station.
 *
 * `jungleTrack.test.ts` holds it to the beats, the drop's framing, the jump over the ravine and its clearances (the temple,
 * the falls, itself).
 */
import type { DarkSectionSpec, RideBeat, RideMechanic, RideV2Spec, SpeedZone, SplineTrackParams, TrackParams } from '@/types/level'
import { buildArcTable } from '@/track/arcLength'
import { tAtDistance } from '@/track/arcLength.hot'
import { GUARDIAN_DIVE } from '@/entities/bosses/guardianMotion.hot'
import { guardianThroat, type GuardianThroat } from '@/entities/bosses/guardianThroat'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { createSplineCurve } from '@/track/curves/SplineCurve'
import { RideBuilder, type MarkerKind } from '@/track/elements/rideBuilder'
import { airtimeHill, bankedTurn, helix } from '@/track/elements/elements'
import { climbingStraight, straightTo, trimUnrolledUps } from '@/track/elements/climbing'
import { jumpGap, placeMechanics, station } from '@/track/elements/mechanicElements'
import { RIDE_V2_DEFAULTS } from '@/track/rideV2'
import { CLIFF, FALLS_SITE, RAVINE, RIDE_EYE as EYE, RIDE_SCALAR, TEMPLE, TEMPLE_SITE, TEMPLE_YAW, TEMPLE_PASSAGE, templeToWorld } from './config'
import { CURTAIN } from './curtain'

/** Units between the turtle's control points. */
const SPACING = 60
const DEG = Math.PI / 180

/** Headings (`RideBuilder`: +z at 0, +x at a quarter turn). */
const WEST = -Math.PI / 2
const EAST = Math.PI / 2
const SOUTH = 0
const LEFT = Math.PI / 2
const RIGHT = -Math.PI / 2

/** Speeds, world units a second. */
const SPEED = { launch: 200, lift: 110, crest: 70, valley: 170, passage: 115, helix: 190, run: 38, brake: 40 } as const

const CORNER = 150
const STATION = { x: -100, y: 12, z: 650 } as const
/**
 * Where the lift and the drop aim: the temple, a little towards the waterfall on its right so that both are in front of the
 * drop (`jungleLayout.test.ts`).
 */
const AIM = { x: TEMPLE_SITE.x + 0.3 * (FALLS_SITE.x - TEMPLE_SITE.x), z: TEMPLE_SITE.z + 0.3 * (FALLS_SITE.z - TEMPLE_SITE.z) } as const
/** The lift: straight at `AIM` up the clearing's west side, to the crest. */
const LIFT = { run: 800, topY: 420 } as const
/** The level crest the car tips over the drop from, slowly. */
const CREST_RUN = 2 * SPACING
/**
 * The first drop: pitched over the edge slowly (`top`), out at the bottom on a wider radius, to the valley run's height.
 * `floor` keeps the valley stretches up on the hillsides: lower, the corridor the track cuts in the hills (`createHeightFunction`)
 * is a trench whose walls hide the waves flying beside it (#1009: 60% of the run with nothing to shoot at 40).
 */
const DROP = { grade: 65 * DEG, top: 40, bottom: 120, floor: 150 } as const
/**
 * The temple's passage (`TEMPLE_PASSAGE`, #1238) in the world: its line runs along the model's x, east turned by the
 * temple's yaw; its west door, the rails' height through it and its length, door to door. The car slows to
 * `SPEED.passage` from `lead` short of the door to the far one.
 */
const PASSAGE = {
  heading: EAST + TEMPLE_YAW,
  west: templeToWorld(-TEMPLE.base, 0),
  y: TEMPLE_SITE.y + TEMPLE_PASSAGE.rail,
  length: 2 * TEMPLE.base,
  lead: 3 * SPACING,
} as const
/** From the drop's foot: a left turn of `turn`, then on down to the passage's height and round right onto its line. */
const APPROACH = { turn: 48 * DEG, radius: 300 } as const
/**
 * Out of the passage's east door, `out` on, then round right onto the straight behind the waterfall's curtain (#1224),
 * `CURTAIN.chord` from the cliff's centre with the cliff on its left (`CURTAIN.heading`).
 */
const CHORD_RUN = { out: SPACING, radius: 2 * CORNER } as const
/** The chord's nearest point to the cliff's centre. */
const CHORD = {
  x: CLIFF.x + CURTAIN.chord * Math.sin(CURTAIN.heading - Math.PI / 2),
  z: CLIFF.z + CURTAIN.chord * Math.cos(CURTAIN.heading - Math.PI / 2),
} as const
/** Past the curtain on the chord, `out` on to the airtime crest, then round onto south and back up to the valley's height. */
const FALLS_RUN = { out: 3 * SPACING } as const
const CREST = { rise: 35, crestRadius: 160, angle: 26 * DEG } as const
/** South down the east valley to the helix. */
const SOUTH_RUN = { toZ: -150 } as const
/**
 * The jump over `RAVINE` on the south run: its booster and ramps, its flight at `speed`, and `lead` from the booster's
 * start to the flight's middle, which lands over the ravine's line (`jungleTrack.test.ts` holds the flight over both rims).
 */
const JUMP = { speed: 350, booster: 10 * EYE, ramp: 12 * EYE, lead: 240 } as const
/** The ravine's line's z where it crosses x. */
const ravineZ = (x: number) => RAVINE.az + ((x - RAVINE.ax) / (RAVINE.bx - RAVINE.ax)) * (RAVINE.bz - RAVINE.az)
const HELIX = { radius: 220, turns: 1.25, climb: 110, bank: 30 * DEG } as const
/** The finale's height, eased into along its straight. */
const RUN = { y: 60 } as const

/** The storyboard's beats: the second the car reaches the `nth` element of a kind, its start or (`middle`) its middle. */
const BEATS: { kind: MarkerKind; second: number; nth?: number; at?: 'middle' | 'end' }[] = [
  { kind: 'liftHill', second: 5 },
  { kind: 'headChopper', second: 26, at: 'end' },
  { kind: 'helix', second: 40, at: 'end' },
]

export interface JungleRide {
  points: RideBuilder['points']
  markers: RideBuilder['markers']
  mechanics: RideMechanic[]
  zones: { kind: SpeedZone['kind']; from: number; to: number; speed: number; accel?: number }[]
  /** The passage through the temple (#1238), door to door: its first and last control points. */
  passage: { from: number; to: number }
}

export function buildJungleRide(): JungleRide {
  const b = new RideBuilder({ ...STATION, heading: WEST, eyeHeight: EYE, spacing: SPACING })
  const mechanics: RideMechanic[] = []
  const zones: JungleRide['zones'] = []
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
  const towards = (x: number, z: number) => onto(Math.atan2(x - b.position.x, z - b.position.z))
  /** On (climbing `rise`), then round right on `r` onto the line through `p` on heading `h`; `turnX`, `turnZ`: the turn's step. */
  const ontoLine = (p: { x: number; z: number }, h: number, r: number, rise = 0) => {
    const h0 = Math.atan2(b.forward.x, b.forward.z)
    const turnX = r * (Math.cos(h) - Math.cos(h0))
    const turnZ = r * (Math.sin(h0) - Math.sin(h))
    const [nx, nz] = [Math.cos(h), -Math.sin(h)]
    const off = nx * (p.x - b.position.x - turnX) + nz * (p.z - b.position.z - turnZ)
    b.mark('straight', () => climbingStraight(b, off / (nx * b.forward.x + nz * b.forward.z), { rise, ease: 4 * EYE }))
    corner(onto(h), { radius: r })
  }
  const passage = { from: 0, to: 0 }

  mechanics.push(station(b, { speed: SPEED.launch }))
  b.mark('straight', () => straightTo(b, 'x', STATION.x - 20 * EYE - 2 * SPACING))
  corner(towards(AIM.x, AIM.z))
  zone('lift', SPEED.lift, () => b.mark('liftHill', () => climbingStraight(b, LIFT.run, { rise: LIFT.topY - y(), ease: 8 * EYE })))
  // Over the top: round onto the temple, slowly, then over the edge with it dead ahead
  zone('lift', SPEED.crest, () => b.mark('straight', () => b.straight(CREST_RUN)))
  b.mark('straight', () => {
    const fall = y() - DROP.floor - (DROP.top + DROP.bottom) * (1 - Math.cos(DROP.grade))
    b.pitch(-DROP.grade, DROP.top)
    b.straight(fall / Math.sin(DROP.grade))
    b.pitch(DROP.grade, DROP.bottom)
  })
  zone('brake', SPEED.valley, () => {
    b.mark('straight', () => b.straight(SPACING))
    corner(APPROACH.turn, { radius: APPROACH.radius })
    ontoLine(PASSAGE.west, PASSAGE.heading, APPROACH.radius, PASSAGE.y - y())
    const toDoor = (PASSAGE.west.x - b.position.x) * b.forward.x + (PASSAGE.west.z - b.position.z) * b.forward.z
    b.mark('straight', () => b.straight(toDoor - PASSAGE.lead))
  })
  // 26 s, out of the dark: through the temple's bottom tier, slowly, door to door
  zone('brake', SPEED.passage, () => {
    b.mark('straight', () => b.straight(PASSAGE.lead))
    passage.from = b.points.length - 1
    b.mark('headChopper', () => b.straight(PASSAGE.length))
    passage.to = b.points.length - 1
  })
  zone('lift', SPEED.valley, () => {
    b.mark('straight', () => b.straight(CHORD_RUN.out))
    ontoLine(CHORD, CURTAIN.heading, CHORD_RUN.radius)
    // Along the chord to the cliff's nearest point and on, out through the curtain
    const along = (CHORD.x - b.position.x) * b.forward.x + (CHORD.z - b.position.z) * b.forward.z
    b.mark('straight', () => b.straight(along + FALLS_RUN.out))
  })
  airtimeHill(b, CREST)
  zone('lift', SPEED.valley, () => {
    corner(onto(SOUTH), { radius: 2 * CORNER })
    b.mark('straight', () => straightTo(b, 'z', ravineZ(b.position.x) - JUMP.lead))
  })
  mechanics.push(jumpGap(b, { speed: JUMP.speed, booster: JUMP.booster, ramp: JUMP.ramp }))
  zone('lift', SPEED.valley, () => b.mark('straight', () => straightTo(b, 'z', SOUTH_RUN.toZ)))
  zone('lift', SPEED.helix, () => helix(b, { radius: HELIX.radius, turns: HELIX.turns, drop: -HELIX.climb, bank: HELIX.bank, hand: -1 }))
  const home = STATION.x + 2 * SPACING
  zone('brake', SPEED.run, () => b.mark('straight', () => straightTo(b, 'x', home + 2 * CORNER, { rise: RUN.y - y(), ease: 10 * EYE })))
  zone('brake', SPEED.brake, () => corner(LEFT))
  b.mark('straight', () => straightTo(b, 'z', STATION.z - CORNER, { rise: STATION.y - y(), ease: 4 * EYE }))
  corner(RIGHT)
  b.mark('straight', () => straightTo(b, 'x', STATION.x + SPACING))
  return { points: b.points, markers: b.markers, mechanics, zones, passage }
}

/**
 * The Temple Guardian's throat (#1419), ridden dark: from its lips, its head down across the end of the finale's straight
 * (`guardianThroat.ts`), to just short of its heart, where it breaks or pulls back; `reach` keeps the trees out of its head.
 * Gated: the Guardian darkens it only while its head is there (`TempleGuardian.tsx` sets `DARK_GATE`).
 */
const THROAT_DARK = { ramp: 30, flashReach: 120, reach: 300 } as const

function throatOn(table: ReturnType<typeof buildArcTable>): GuardianThroat {
  const throat = guardianThroat(table)
  if (!throat) throw new Error('jungle ride: no straight for the guardian to lay its head across')
  return throat
}

/**
 * The throat on the ride the game ships (`gen-ride-levels.mjs` bakes it into `jungleLevel.ts` as `JUNGLE_GUARDIAN_THROAT`, so
 * `TempleGuardian.tsx` reads numbers and the jungle's chunk carries no `guardianThroat`, #2151).
 */
export const shippedGuardianThroat = (track: TrackParams) => throatOn(buildArcTable(createTrackCurve(track)))

function guardianThroatDark(curve: ReturnType<typeof createSplineCurve>): DarkSectionSpec {
  const table = buildArcTable(curve)
  const throat = throatOn(table)
  const at = (s: number) => tAtDistance(table, s)
  return {
    from: at(throat.mouthS - THROAT_DARK.ramp),
    to: at(throat.heartS - GUARDIAN_DIVE.recoilAhead),
    ramp: at(throat.mouthS) - at(throat.mouthS - THROAT_DARK.ramp),
    flashReach: THROAT_DARK.flashReach,
    reach: THROAT_DARK.reach,
    gated: true,
  }
}

/** The ride's v2 spec, mechanics and the storyboard's beats placed on the built track. */
export function buildJungleTrack(): SplineTrackParams {
  const ride = buildJungleRide()
  const points = trimUnrolledUps(ride.points)
  const curve = createSplineCurve(points)
  const share = (i: number) => curve.knotT(i)
  const zones: SpeedZone[] = ride.zones.map((z) => ({ ...z, from: share(z.from), to: share(z.to) }))
  const beats: RideBeat[] = BEATS.map(({ kind, second, nth = 0, at }) => {
    const m = ride.markers.filter((k) => k.kind === kind)[nth]
    if (!m) throw new Error(`jungle ride: no ${kind} for its beat`)
    return { at: share(at === 'end' ? m.to : at === 'middle' ? Math.round((m.from + m.to) / 2) : m.from), second }
  })
  const rideV2: RideV2Spec = { zones, beats, drag: RIDE_V2_DEFAULTS.drag / 2 }
  // The passage rides dark (#1238): the light goes over the run in to the west door, dark door to door, and comes back as
  // far past the east one, then again through the Guardian's throat. Its targets are spiders on its side walls (`walls.ts`): the rails leave no room for walkers on its floor.
  const ramp = share(ride.passage.from) - share(ride.passage.from - 2)
  const darkSections = [{ from: share(ride.passage.from - 2), to: share(ride.passage.to) + ramp, ramp, flashReach: 400 }, guardianThroatDark(curve)]
  return {
    curve: 'spline',
    controlPoints: points,
    scalar: RIDE_SCALAR,
    ride: 'v2',
    rideV2,
    mechanics: placeMechanics(curve, ride.mechanics),
    darkSections,
    color1: 0xd8c9a0,
    color2: 0x3f8a4a,
  }
}

export const JUNGLE_TRACK: SplineTrackParams = buildJungleTrack()
