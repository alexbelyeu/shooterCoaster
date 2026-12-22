import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { RideMechanic, TrackParams } from '@/types/level'
import { buildArcTable } from './arcLength'
import { distanceAtT, tAtLoopDistance } from './arcLength.hot'
import { buildMechanicsRide, MECHANICS_SPEEDS } from './elements/mechanicsRide'
import { DEMO_EYE } from './elements/demoRide'
import { buildTrackGeometry } from './trackGeometry'
import { getTrackDimensions } from './trackDimensions'
import { dropPieceLength, trackGaps, withMechanics } from './mechanics'
import { backwardsTurn, dropPiecePosition } from './mechanics.hot'
import { buildDropGuideEdges, buildMechanicsGeometry } from './mechanicsGeometry'
import { BEAT_TOLERANCE_SECONDS, buildRidePlan, RIDE_V2_DEFAULTS, type RidePlan } from './rideV2'
import { planDistance, planSpeed, planStopShare, planTimeAt } from './rideV2.hot'
import { rideModel, rideProfile } from './ridePhysics'
import { riddenBetween } from './ridePhysics.hot'
import { createSeatPose, seatPose } from './seatPose.hot'

const ride = buildMechanicsRide()
const table = buildArcTable(ride.curve)
const length = table.length
const dims = getTrackDimensions({ scalar: 20 })
const spec = withMechanics(ride.spec, ride.mechanics, length)
const plan = buildRidePlan(table, spec)
const g = RIDE_V2_DEFAULTS.gravity

function mechanic<K extends RideMechanic['kind']>(kind: K): Extract<RideMechanic, { kind: K }> {
  return ride.mechanics.find((m) => m.kind === kind) as Extract<RideMechanic, { kind: K }>
}

/** Seconds after GO the plan first reaches share `at` of the lap. */
const timeAt = (p: RidePlan, at: number) => planTimeAt(p, at * length)
const speedAt = (p: RidePlan, at: number) => planSpeed(p, timeAt(p, at))

describe('station + launch (#699)', () => {
  const station = mechanic('station')

  it('starts standing at the station and launches on GO to its speed by the fins’ end, ~2 s', () => {
    expect(station.from).toBe(0)
    expect(planDistance(plan, 0)).toBe(0)
    expect(planSpeed(plan, 0)).toBe(0)
    expect(speedAt(plan, station.to)).toBeGreaterThan(MECHANICS_SPEEDS.launch * 0.9)
    expect(timeAt(plan, station.to)).toBeGreaterThan(1.5)
    expect(timeAt(plan, station.to)).toBeLessThan(3)
  })

  it('builds the station and its fins', () => {
    const geometry = buildMechanicsGeometry(ride.curve, table, [station], dims, new THREE.Color(1, 0, 0))
    expect(geometry?.attributes.position.count).toBeGreaterThan(0)
    geometry?.dispose()
  })

  it('must be at the ride’s start, on a v2 ride', () => {
    expect(() => withMechanics({}, [{ ...station, from: 0.1, to: 0.2 }], length)).toThrow(/at 0/)
    const track: TrackParams = {
      curve: 'spline', controlPoints: [], scalar: 20, rollerSpeed: 0, minRollerSpeed: 0, color1: 0, color2: 0, mechanics: [station],
    }
    expect(() => rideModel(track, table)).toThrow(/v2/)
  })
})

describe('jump gap (#699)', () => {
  const gap = mechanic('jumpGap')
  const lip = ride.curve.getPointAt(gap.from).clone()
  const heading = ride.curve.getTangentAt(gap.from).clone().setY(0).normalize()
  // `jumpGap`'s default take-off angle.
  const angle = Math.PI / 7

  it('reaches the lip at the speed its arc was built for', () => {
    expect(Math.abs(speedAt(plan, gap.from) / MECHANICS_SPEEDS.jump - 1)).toBeLessThan(0.03)
  })

  it('flies a ballistic arc at that speed, in its time, to the landing at the lip’s height', () => {
    const v = MECHANICS_SPEEDS.jump
    const level = v * Math.cos(angle)
    let worst = 0
    for (let i = 0; i <= 40; i++) {
      const p = ride.curve.getPointAt(gap.from + ((gap.to - gap.from) * i) / 40)
      const x = p.clone().sub(lip).dot(heading)
      const ballistic = x * Math.tan(angle) - (g * x * x) / (2 * level * level)
      worst = Math.max(worst, Math.abs(p.y - lip.y - ballistic))
    }
    expect(worst).toBeLessThan(0.5)
    const landing = ride.curve.getPointAt(gap.to).clone().sub(lip)
    expect(Math.abs(landing.y)).toBeLessThan(0.5)
    expect(Math.abs(landing.dot(heading) / ((v * v * Math.sin(2 * angle)) / g) - 1)).toBeLessThan(0.02)
    const flight = timeAt(plan, gap.to) - timeAt(plan, gap.from)
    expect(Math.abs(flight / ((2 * v * Math.sin(angle)) / g) - 1)).toBeLessThan(0.05)
  })

  it('leaves the gap open: no rails, spine or ties', () => {
    const gaps = trackGaps([gap], length, dropPieceLength(DEMO_EYE))
    const geometry = buildTrackGeometry(ride.curve, table, dims, 2000, [1, 0, 0], [1, 1, 0], gaps)
    const pos = geometry.attributes.position
    const index = geometry.index!
    const apex = ride.curve.getPointAt((gap.from + gap.to) / 2)
    const near = new THREE.Vector3()
    let closest = Infinity
    for (let i = 0; i < index.count; i++) closest = Math.min(closest, near.fromBufferAttribute(pos, index.getX(i)).distanceTo(apex))
    geometry.dispose()
    const halfGap = ((gap.to - gap.from) * length) / 2
    expect(closest).toBeGreaterThan(halfGap * 0.8)
  })
})

describe('drop track (#699)', () => {
  const drop = mechanic('dropTrack')
  const top = ride.curve.getPointAt(drop.from).clone()
  const bottom = ride.curve.getPointAt(drop.to).clone()

  it('brakes late to a stop at the top, holds its seconds, then free-falls straight down', () => {
    const stop = plan.stops.find((s) => Math.abs(s.distance - drop.from * length) < 1e-6)!
    expect(stop.end - stop.start).toBeCloseTo(drop.seconds, 1)
    expect(planStopShare(plan, (stop.start + stop.end) / 2)).toBeCloseTo(0.5, 1)
    const crawl = RIDE_V2_DEFAULTS.crawl
    expect(planSpeed(plan, stop.start - 1 / 60)).toBeLessThan(crawl * 1.5)
    expect(planSpeed(plan, stop.start - 0.5)).toBeGreaterThan(crawl * 3)
    const height = top.y - bottom.y
    expect(height).toBeGreaterThan(35)
    const fall = Math.sqrt(2 * g * height)
    const fastest = Math.max(...Array.from({ length: 40 }, (_, i) => speedAt(plan, drop.from + ((drop.to - drop.from) * (i + 1)) / 41)))
    expect(fastest / fall).toBeGreaterThan(0.85)
    expect(fastest / fall).toBeLessThan(1.1)
  })

  it('keeps the seat upright facing the drop’s heading, the piece under it', () => {
    const pose = createSeatPose()
    const heading = ride.curve.getTangentAt(drop.from).clone().setY(0).normalize()
    const piece = new THREE.Vector3()
    const pieceShare = dropPieceLength(DEMO_EYE) / 2 / length
    for (let i = 0; i <= 10; i++) {
      const t = drop.from + ((drop.to - drop.from) * i) / 10
      seatPose(ride.curve, table, t, dims.trackScale, DEMO_EYE, pose, ride.mechanics)
      expect(pose.up.y).toBe(1)
      expect(pose.look.dot(heading)).toBeGreaterThan(0.999)
      dropPiecePosition(ride.curve, drop, t, pieceShare, piece)
      expect(piece.distanceTo(pose.eye)).toBeCloseTo(DEMO_EYE, 5)
    }
    expect(dropPiecePosition(ride.curve, drop, drop.from - 0.01, pieceShare, piece).distanceTo(top)).toBeLessThan(1e-6)
    expect(dropPiecePosition(ride.curve, drop, drop.to + pieceShare / 2, pieceShare, piece).distanceTo(bottom)).toBeLessThan(1e-6)
  })

  it('is in drop pose for the whole stop at the top, at the t the plan holds it at (#719)', () => {
    const stop = plan.stops.find((s) => Math.abs(s.distance - drop.from * length) < 1e-6)!
    const pose = createSeatPose()
    const heading = ride.curve.getTangentAt(drop.from).clone().setY(0).normalize()
    let worst = Infinity
    for (let time = stop.start; time < stop.end; time += 1 / 60) {
      const t = tAtLoopDistance(table, planDistance(plan, time))
      seatPose(ride.curve, table, t, dims.trackScale, DEMO_EYE, pose, ride.mechanics, planStopShare(plan, time))
      worst = Math.min(worst, pose.up.y, pose.look.dot(heading))
    }
    expect(tAtLoopDistance(table, stop.distance)).not.toBe(drop.from)
    expect(worst).toBeGreaterThan(0.999)
  })

  it('opens the rails down the shaft and builds its guides', () => {
    const [[from, to]] = trackGaps([drop], length, dropPieceLength(DEMO_EYE))
    expect(from).toBeLessThan(drop.from * length)
    expect(to).toBeGreaterThan(drop.to * length)
    const geometry = buildMechanicsGeometry(ride.curve, table, [drop], dims, new THREE.Color(1, 0, 0))
    expect(geometry?.attributes.position.count).toBeGreaterThan(0)
    geometry?.dispose()
  })

  it('edges the guide posts a little outside them on every side (#2325)', () => {
    const posts = buildMechanicsGeometry(ride.curve, table, [drop], dims, new THREE.Color(1, 0, 0))!
    const edges = buildDropGuideEdges(ride.curve, drop, dims)
    posts.computeBoundingBox()
    edges.computeBoundingBox()
    const inner = posts.boundingBox!
    const outer = edges.boundingBox!
    expect(outer.containsBox(inner)).toBe(true)
    expect(outer.max.y - inner.max.y).toBeCloseTo(dims.eyeHeight * 0.014, 3)
    posts.dispose()
    edges.dispose()
  })
})

describe('backwards (#699)', () => {
  const back = mechanic('backwards')
  const stops = plan.stops.filter((s) => s.distance < length && [back.from, back.to].some((at) => Math.abs((s.distance % length) - at * length) < 1e-6))

  it('stops on each turntable for its seconds and launches out of the first', () => {
    expect(stops).toHaveLength(2)
    for (const stop of stops) expect(stop.end - stop.start).toBeCloseTo(back.seconds, 1)
    expect(Math.max(...Array.from({ length: 20 }, (_, i) => speedAt(plan, back.from + ((back.to - back.from) * i) / 20)))).toBeGreaterThan(MECHANICS_SPEEDS.backwards * 0.9)
  })

  it('turns the seat round on the first turntable, rides facing back, turns forward on the second', () => {
    const mid = (back.from + back.to) / 2
    const turnAt = (at: number, stopShare: number) => backwardsTurn(ride.mechanics, at * length, length, stopShare)
    expect(turnAt(back.from - 0.001, -1)).toBe(0)
    expect(turnAt(back.from, -1)).toBe(0)
    expect(turnAt(back.from, 0.5)).toBe(0.5)
    expect(turnAt(mid, -1)).toBe(1)
    expect(turnAt(back.to, -1)).toBe(1)
    expect(turnAt(back.to, 0.25)).toBe(0.75)
    expect(turnAt(back.to + 0.001, -1)).toBe(0)

    const pose = createSeatPose()
    seatPose(ride.curve, table, mid, dims.trackScale, DEMO_EYE, pose, ride.mechanics, -1)
    expect(pose.look.dot(pose.tangent)).toBeLessThan(-0.95)
    expect(pose.up.y).toBeGreaterThan(0.99)
    seatPose(ride.curve, table, back.to + 0.01, dims.trackScale, DEMO_EYE, pose, ride.mechanics, -1)
    expect(pose.look.dot(pose.tangent)).toBeGreaterThan(0.95)
  })

  it('the live seat turns with the plan’s own stops', () => {
    const [first] = stops
    const t = timeAt(plan, back.from)
    expect(Math.abs(t - first.start)).toBeLessThan(0.05)
    expect(backwardsTurn(ride.mechanics, back.from * length, length, planStopShare(plan, (first.start + first.end) / 2))).toBeCloseTo(0.5, 1)
  })

  it('never flips the seat round for a frame as the car arrives at or leaves a turntable (#719)', () => {
    stops.forEach((stop, i) => {
      // Forward to back on the first table, back to forward on the second: the turn only ever moves one way.
      const [before, after] = i === 0 ? [0, 1] : [1, 0]
      // 60 fps frames on the plan's own grid and off it, from a second before the stop to a second after, at the
      // t the seat is posed at (the arc table's, a hair off the stop's end).
      for (const phase of [0, 0.37]) {
        let last = before
        let backstep = 0
        for (let time = stop.start - 1 + phase / 60; time < stop.end + 1; time += 1 / 60) {
          const t = tAtLoopDistance(table, planDistance(plan, time))
          const turn = backwardsTurn(ride.mechanics, distanceAtT(table, t), length, planStopShare(plan, time))
          backstep = Math.max(backstep, (last - turn) * (after - before))
          last = turn
        }
        expect(backstep).toBe(0)
        expect(last).toBe(after)
      }
    })
  })
})

describe('the mechanics on the solved ride (#699)', () => {
  it('lands storyboard beats around its stops within the solver’s tolerance, the stops unwarped', () => {
    const drop = mechanic('dropTrack')
    const back = mechanic('backwards')
    const beats = [
      { at: drop.to, second: timeAt(plan, drop.to) * 1.15 },
      { at: (back.from + back.to) / 2, second: timeAt(plan, (back.from + back.to) / 2) * 1.1 },
      { at: 0.97, second: timeAt(plan, 0.97) * 0.95 },
    ]
    const solved = buildRidePlan(table, { ...spec, beats })
    beats.forEach((beat, i) => expect(Math.abs(solved.landed[i] - beat.second)).toBeLessThan(BEAT_TOLERANCE_SECONDS))
    expect(solved.scales.some((a) => Math.abs(a - 1) > 0.05)).toBe(true)
    for (const stop of solved.stops.slice(0, 3)) expect(stop.end - stop.start).toBeCloseTo(1.5, 1)
  })

  it('keeps the stops and the frames easing into and out of them out of the ride’s slowest speed (#719)', () => {
    expect(plan.minSpeed).toBe(RIDE_V2_DEFAULTS.crawl)
    expect(plan.minSpeed).toBe(buildRidePlan(table, { ...spec, holds: [] }).minSpeed)
  })

  it('spawning’s ride profile holds still through a stop', () => {
    const profile = rideProfile(table, { roll: 0, min: 0, max: 0, plan }, 60)
    const [stop] = plan.stops
    const from = Math.ceil(stop.start * 10 + 1) / 10
    const to = Math.floor(stop.end * 10 - 1) / 10
    expect(to).toBeGreaterThan(from)
    expect(riddenBetween(profile, from, to)).toBeCloseTo(0, 6)
  })
})

describe('tow (#1370)', () => {
  const tow = { kind: 'tow', from: 0.4, to: 0.5, speed: 30, cable: 40 } as const

  it('carries the car at exactly its speed, with no rails under it', () => {
    const zones = withMechanics({}, [tow], length).zones ?? []
    expect(zones[0]).toEqual({ kind: 'carry', from: 0.4, to: 0.5, speed: 30 })
    expect(trackGaps([tow], length, dropPieceLength(DEMO_EYE))).toEqual([[0.4 * length, 0.5 * length]])
  })

  it('needs a speed and a cable', () => {
    expect(() => withMechanics({}, [{ ...tow, cable: 0 }], length)).toThrow(/cable/)
  })
})
