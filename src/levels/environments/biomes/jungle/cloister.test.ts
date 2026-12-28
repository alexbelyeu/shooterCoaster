import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'
import { buildTrackIndex, trackFrameAt } from '@/levels/environments/shared/trackClearance'
import { createHeightFunction, sampleTrackPath } from '@/utils/terrainNoise'
import { cloisterBays, cloisterGate, eyesLit, FACE_BAYS, STANDS_FROM } from './cloister'
import { cloisterEyes, cloisterGeometry, EYE_PAIR_VERTICES } from './cloisterGeometry'
import { BLOOM_CLEAR, bloomArches, bloomSpan } from './bloom'
import { CLOISTER, RIDE_EYE } from './config'

const level = shippedLevel('level8')
const curve = createTrackCurve(level.track)
const table = buildArcTable(curve)
const groundFn = createHeightFunction('jungle', sampleTrackPath((t) => curve.getPointAt(t)))
const speeds = rideModel(level.track, table)
const profile = rideProfile(table, speeds, 45)
const gate = cloisterGate(table, groundFn)
const bays = cloisterBays(table, groundFn)
const index = buildTrackIndex(table)
const stone = cloisterGeometry(gate, bays).getAttribute('position')

describe("the Guardian's cloister (#2951)", () => {
  it('is ridden between 36.5 s and his tell, half-way up the helix', () => {
    expect(CLOISTER.from).toBeGreaterThan(riddenAt(profile, 36.5))
    expect(CLOISTER.to).toBeLessThan(riddenAt(profile, 38))
  })

  it("keeps out of the ride's envelope on every stretch", () => {
    // Along each triangle's edges too: a slab's corners can stand either side of the rails
    let worst = Infinity
    const at = (v: number) => [stone.getX(v), stone.getY(v), stone.getZ(v)]
    for (let v = 0; v < stone.count; v++) {
      const [a, b] = [at(v), at(v % 3 === 2 ? v - 2 : v + 1)]
      for (let k = 0; k < 8; k++) {
        const [x, y, z] = a.map((p, i) => p + ((b[i] - p) * k) / 8)
        index.near(x, z, BLOOM_CLEAR.lateral, (i) => {
          worst = Math.min(worst, y - (table.y[i] + RIDE_EYE))
          return false
        })
      }
    }
    expect(worst).toBeGreaterThan(BLOOM_CLEAR.over)
  })

  it('goes up with the whole of it over 60 degrees off the way the car faces', () => {
    const car = trackFrameAt(table, STANDS_FROM)
    for (let v = 0; v < stone.count; v++) {
      const [x, z] = [stone.getX(v) - car.x, stone.getZ(v) - car.z]
      expect((x * car.tx + z * car.tz) / Math.hypot(x, z)).toBeLessThan(0.5)
    }
  })

  it('stands in the ground, and no arch of the nave stands in it', () => {
    for (const bay of [gate, ...bays]) {
      expect(bay.y + Math.max(bay.wallFoot, bay.columnFoot)).toBeLessThan(groundFn(bay.x, bay.z) + CLOISTER.roof)
      expect(Math.max(bay.wallFoot, bay.columnFoot)).toBeLessThan(0)
    }
    for (const { points } of bloomArches(table, groundFn, bloomSpan(table, speeds))) {
      const crown = points[points.length >> 1]
      for (const bay of [gate, ...bays]) expect(Math.hypot(crown.x - bay.x, crown.z - bay.z)).toBeGreaterThan(20)
    }
  })

  it("lights the gate's eyes before the car is at it, then each face's in turn, and none before the helix", () => {
    expect(eyesLit(riddenAt(profile, 34))).toBe(0)
    expect(eyesLit(riddenAt(profile, 36))).toBe(1)
    expect(eyesLit(CLOISTER.to)).toBe(1 + FACE_BAYS.length)
    expect(cloisterEyes(gate, bays).getAttribute('position').count).toBe(EYE_PAIR_VERTICES * (1 + FACE_BAYS.length))
  })
})
