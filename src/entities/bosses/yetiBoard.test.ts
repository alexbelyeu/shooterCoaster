import { describe, expect, it } from 'vitest'
import type { ArcTable } from '@/track/arcLength'
import { YETI_BODY } from './bossBodies'
import { YETI_LAST_ROAR } from './yetiMotion.hot'
import {
  NEAREST_CAR, YETI_BOARD, boardHit, boardLand, boardWindowEnd, boundAt, carAhead, createBoard, pointAtLoopDistance, seatOf, toppleAside,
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
    // A slot it holds in the frame (`YETI_PERCH`: its head under `YETI_ROAM.pickTops`), up the valley floor beside the track.
    const from = { x: 420, y: 60, z: -(seat0 + 1400) }
    const out: Bound = { t: 0, lift: 0, scale: 1 }
    for (let u = 0; u <= YETI_BOARD.boundS + 1e-9; u += 0.05) {
      const rideS = seat0 + SPEED * u
      const b = boundAt(out, u)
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
    }
    const end = boundAt(out, YETI_BOARD.boundS)
    expect(end.t).toBe(1)
    expect(end.lift).toBeCloseTo(0, 6)
    expect(end.scale).toBeCloseTo(YETI_BOARD.scale, 6)
  })

  it('it shrinks as it closes, so it never swells over the frame', () => {
    const out: Bound = { t: 0, lift: 0, scale: 1 }
    let last = Infinity
    for (let u = 0; u <= YETI_BOARD.boundS; u += 0.1) {
      const s = boundAt(out, u).scale
      expect(s).toBeLessThanOrEqual(last)
      last = s
    }
  })

  it('a missed window lets it climb a car closer, never past the car ahead of the rider', () => {
    const b: Board = createBoard()
    boardLand(b, 0)
    expect(b.car).toBe(1)
    for (let w = 0; w < 6; w++) boardWindowEnd(b, w, 1 + w * YETI_LAST_ROAR.period)
    expect(b.car).toBe(NEAREST_CAR)
    expect(seatOf(b, 100)).toBe(NEAREST_CAR)
  })

  it("a window's hits knock it back one car, once, never off the front car", () => {
    const b = createBoard()
    boardLand(b, 0)
    boardWindowEnd(b, 0, 2)
    expect(b.car).toBe(2)
    expect(boardHit(b, 1, 5)).toBe(true)
    expect(boardHit(b, 1, 5.5)).toBe(false)
    expect(b.car).toBe(1)
    // The window it was hit in closes: no climb.
    boardWindowEnd(b, 1, 7)
    expect(b.car).toBe(1)
    boardHit(b, 2, 9)
    boardHit(b, 3, 13)
    expect(b.car).toBe(0)
  })

  it('the first roar aboard counts: window -1 takes a hit and closes untouched or not', () => {
    // The last fist broke mid-roar, so the window counter never left -1.
    const b = createBoard()
    boardLand(b, 0)
    boardWindowEnd(b, -1, 1)
    expect(b.car).toBe(2)
    boardWindowEnd(b, 0, 3)
    expect(b.car).toBe(3)
    expect(boardHit(b, -1, 4)).toBe(true)
    expect(b.car).toBe(2)
    boardWindowEnd(b, -1, 5)
    expect(b.car).toBe(2)
  })

  it('it climbs smoothly between cars', () => {
    const b = createBoard()
    boardLand(b, 10)
    const mid = seatOf(b, 10 + YETI_BOARD.climbS / 2)
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(1)
    expect(seatOf(b, 10 + YETI_BOARD.climbS)).toBe(1)
  })

  it('at the car ahead of the rider, its head stays under the crosshair while it crouches and climbs', () => {
    const top = YETI_BOARD.carTop - YETI_BOARD.dip + (YETI_BODY.head[1] + 100) * YETI_BOARD.scale * Math.cos(0.5)
    expect(top).toBeLessThan(EYE)
    // Reared up it stands a little over the eye line, under the centre third's top.
    const reared = YETI_BOARD.carTop + (YETI_BODY.fistRoar[1] + 60) * YETI_BOARD.scale
    expect(Math.atan2(reared - EYE, carAhead(NEAREST_CAR))).toBeLessThan(V_HALF / 3)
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
