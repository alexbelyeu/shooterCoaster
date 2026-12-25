import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'
import { shippedLevel } from '@/levels/shippedLevels'
import { rareSight } from './rareSight'

const track = shippedLevel('level8').track
const table = buildArcTable(createTrackCurve(track))
const profile = rideProfile(table, rideModel(track, table), 60)
/** The car's speed in the temple's passage (`SPEED.passage` in jungleTrack.ts), what each second of creeper drag costs in distance. */
const PASSAGE_SPEED = 115

describe("level 8's golden idol (#2630)", () => {
  const { from, at } = rareSight.visits[0]
  const mesh = new THREE.Object3D()

  // Each uncut creeper holds the car back ~0.33 s (`SNAG_DRAG`), up to a second: the idol must be seen from either ride.
  for (const lost of [0, 0.5, 1]) {
    it(`stays ahead of the car for the whole visit with ${lost} s of ride lost to creepers`, () => {
      const spot = riddenAt(profile, at)
      for (let k = 0; k <= 1; k += 0.05) {
        rareSight.pose(mesh, k)
        const t = from + k * rareSight.seconds
        const car = riddenAt(profile, t) - lost * PASSAGE_SPEED
        // +z is back toward the rider, so the idol is `spot - z` along the track.
        expect(spot - mesh.position.z - car).toBeGreaterThan(20)
      }
    })
  }
})
