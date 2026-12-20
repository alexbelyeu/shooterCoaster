import { describe, expect, it } from 'vitest'
import type { ArcTable } from '@/track/arcLength'
import { YETI_BODY } from './bossBodies'
import { YETI_STAND } from './yetiMotion.hot'
import {
  NEAREST_CAR, YETI_BOARD, boardClimb, boardHit, boardLand, boundAt, carAhead, createBoard, landJolt, pointAtLoopDistance, seatOf, toppleAside,
  type Board, type Bound, type Topple,
} from './yetiBoard.hot'

/** A straight track north (-z) along the floe valley, sampled every unit. */
function straightTrack(length: number): ArcTable {
  const count = length + 1
  const s = new Float64Array(count)
  const x = new Float64Array(count)
  const y = new Float64Array(count)
  const z = new Float64Array(count)
  for (let i = 0; i < count; i++) {
    s[i] = i
    z[i] = -i
  }
  return { count, t: s.map((v) => v / length), s, x, y, z, length }
}

/** Level 4's rider: eye 7.9 over the rails, vertical FOV 80, 16:9, looking along the track, at ~150 units a second down the valley. */
const EYE = 7.9
const V_HALF = (40 * Math.PI) / 180
const H_HALF = Math.atan(Math.tan(V_HALF) * (16 / 9))
const SPEED = 150
/** Pixels a unit at distance 1 stands in the review's 540 px tall frame. */
const PX_PER_UNIT = 270 / Math.tan(V_HALF)

/** The angles off the rider's look (looking -z) to a point. */
function offLook(seatZ: number, px: number, py: number, pz: number) {
  const ahead = seatZ - pz
  return { ahead, side: Math.atan2(Math.abs(px), ahead), up: Math.atan2(py - EYE, ahead) }
}

const at = { x: 0, y: 0, z: 0 }

describe('the Yeti boards the train (#1385)', () => {
  it('the cars run from the front car to the one ahead of the rider, one car length apart', () => {
    expect(carAhead(NEAREST_CAR)).toBe(YETI_BOARD.carLength)
    expect(carAhead(0)).toBe(YETI_BOARD.cars * YETI_BOARD.carLength)
  })

  it('its bound from the ridge lands on the front car as it rolls, in frame from the moving seat all the way', () => {
    const track = straightTrack(4000)
    const seat0 = 500
    // `YETI_PERCH`'s first slot, held in the frame (its head under `YETI_ROAM.pickTops`), up the valley floor beside the track,
    // its feet `YETI_STAND.underEye` under the rider's eye as the perch caps them.
    const from = { x: 420, y: EYE - YETI_STAND.underEye, z: -(seat0 + 1440) }
    const out: Bound = { t: 0, lift: 0, scale: 1 }
    for (let u = 0; u <= YETI_BOARD.boundS + 1e-9; u += 0.05) {
      const rideS = seat0 + SPEED * u
      const b = boundAt(out, u, YETI_STAND.scale)
      pointAtLoopDistance(track, rideS + carAhead(0), at)
      const x = from.x + (at.x - from.x) * b.t
      const z = from.z + (at.z - from.z) * b.t
      const y = from.y + (at.y + YETI_BOARD.carTop - from.y) * b.t + b.lift
      // Its chest and its head as drawn at this scale.
      for (const h of [YETI_BODY.chest[1], YETI_BODY.head[1] + 100]) {
        const a = offLook(-rideS, x, y + h * b.scale, z)
        expect(a.ahead).toBeGreaterThan(0)
        expect(a.side).toBeLessThan(H_HALF * 0.9)
        expect(Math.abs(a.up)).toBeLessThan(V_HALF * 0.9)
      }
      // No speck mid-air (#2122): ~150 px tall or more in the review's 540 px frame all the way to the car.
      const tall = ((YETI_BODY.head[1] + 100) * b.scale) / Math.hypot(-rideS - z, x)
      expect(tall * PX_PER_UNIT).toBeGreaterThan(150)
    }
    const end = boundAt(out, YETI_BOARD.boundS, YETI_STAND.scale)
    expect(end.t).toBe(1)
    expect(end.lift).toBeCloseTo(0, 6)
    expect(end.scale).toBeCloseTo(YETI_BOARD.scale, 6)
  })

  it('it shrinks as it closes, so it never swells over the frame', () => {
    const out: Bound = { t: 0, lift: 0, scale: 1 }
    let last = Infinity
    for (let u = 0; u <= YETI_BOARD.boundS; u += 0.1) {
      const s = boundAt(out, u, YETI_STAND.scale).scale
      expect(s).toBeLessThanOrEqual(last)
      last = s
    }
  })

  it('it climbs a car closer after each breath, hit or not, never past the car ahead of the rider', () => {
    const b: Board = createBoard()
    boardLand(b, 0)
    expect(b.car).toBe(0)
    boardClimb(b, YETI_BOARD.restS - 0.01)
    expect(b.car).toBe(0)
    boardClimb(b, YETI_BOARD.restS)
    expect(b.car).toBe(Math.min(1, NEAREST_CAR))
    for (let age = 1; age < 20; age += 0.1) boardClimb(b, age)
    expect(b.car).toBe(NEAREST_CAR)
    expect(seatOf(b, 100)).toBe(NEAREST_CAR)
  })

  it("a window's hits knock it back one car, once, never off the front car, and it climbs on after its stagger", () => {
    const b = createBoard()
    boardLand(b, 0)
    boardClimb(b, 1)
    expect(b.car).toBe(1)
    expect(boardHit(b, 0, 3)).toBe(true)
    expect(boardHit(b, 0, 3.5)).toBe(false)
    expect(b.car).toBe(0)
    expect(boardHit(b, 1, 3.6)).toBe(true)
    expect(b.car).toBe(0)
    boardClimb(b, 3.6 + YETI_BOARD.knockS + YETI_BOARD.restS - 0.01)
    expect(b.car).toBe(0)
    boardClimb(b, 3.6 + YETI_BOARD.knockS + YETI_BOARD.restS)
    expect(b.car).toBe(1)
  })

  it('the first roar aboard counts: window -1 takes a hit once', () => {
    // The last fist broke mid-roar, so the window counter never left -1.
    const b = createBoard()
    boardLand(b, 0)
    boardClimb(b, 1)
    expect(boardHit(b, -1, 2)).toBe(true)
    expect(b.car).toBe(0)
    expect(boardHit(b, -1, 2.5)).toBe(false)
  })

  it('it climbs smoothly between cars', () => {
    const b = createBoard()
    boardLand(b, 10)
    const go = 10 + YETI_BOARD.restS
    boardClimb(b, go)
    const mid = seatOf(b, go + YETI_BOARD.climbS / 2)
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(1)
    expect(seatOf(b, go + YETI_BOARD.climbS)).toBe(1)
  })

  it('its landing slams the car down and it springs back', () => {
    expect(landJolt(-0.1)).toBe(0)
    expect(landJolt(0)).toBe(YETI_BOARD.jolt)
    expect(landJolt(YETI_BOARD.joltS)).toBe(0)
    for (let u = 0; u < YETI_BOARD.joltS; u += 0.02) expect(Math.abs(landJolt(u))).toBeLessThanOrEqual(YETI_BOARD.jolt)
  })

  it('aboard it stands big in the frame on the front car and towers over the rider at the next, its chest in the centre third (#2122)', () => {
    const tall = (YETI_BODY.head[1] + 100) * YETI_BOARD.scale
    expect((tall / carAhead(0)) * PX_PER_UNIT).toBeGreaterThan(160)
    expect(carAhead(NEAREST_CAR)).toBeLessThan(carAhead(0))
    const floor = YETI_BOARD.carTop - YETI_BOARD.dip
    for (const h of [YETI_BODY.chest[1], YETI_BODY.fistRoar[1] + 60]) {
      expect(Math.atan2(floor + h * YETI_BOARD.scale - EYE, carAhead(NEAREST_CAR))).toBeLessThan(V_HALF / 3)
    }
  })

  it('beaten, it topples off the side into the water', () => {
    const out: Topple = { roll: 0, out: 0, drop: 0 }
    toppleAside(out, 0)
    expect(out.roll).toBe(0)
    expect(out.drop).toBe(0)
    toppleAside(out, YETI_BOARD.toppleS * 0.6 + YETI_BOARD.sinkS)
    expect(out.roll).toBeGreaterThan(1.3)
    expect(out.out).toBeGreaterThan(YETI_BOARD.carWidth / 2)
    expect(out.drop).toBe(1)
  })
})

describe('pointAtLoopDistance', () => {
  it('reads a point between samples and wraps past the seam', () => {
    const table = straightTrack(100)
    const at = { x: 0, y: 0, z: 0 }
    pointAtLoopDistance(table, 25.5, at)
    expect(Math.abs(at.z)).toBeCloseTo(25.5, 2)
    pointAtLoopDistance(table, 125.5, at)
    expect(Math.abs(at.z)).toBeCloseTo(25.5, 2)
    pointAtLoopDistance(table, -10, at)
    expect(Math.abs(at.z)).toBeCloseTo(90, 2)
  })
})
