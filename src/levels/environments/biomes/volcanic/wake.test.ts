import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { RUN_SECONDS } from '@/levels/pacing'
import { buildArcTable } from '@/track/arcLength'
import { tAtLoopDistance } from '@/track/arcLength.hot'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { VOLCANO_SITE } from '../../volcanoGeometry'
import { wakeFront } from './wake'

const { track } = shippedLevel('level5')
const curve = createTrackCurve(track)
const table = buildArcTable(curve)
const profile = rideProfile(table, rideModel(track, table), RUN_SECONDS)
const railsAt = (second: number) => curve.getPointAt(tAtLoopDistance(table, profile[Math.round(second * 10)]))

describe('the slope wakes (level5, #2420)', () => {
  it('sends the crack ahead of the car from the tube to the hole in the flank', () => {
    for (let s = 2; s <= 14; s++) expect(wakeFront(s)).toBeGreaterThan(railsAt(s).x - VOLCANO_SITE.x)
    expect(wakeFront(0)).toBeLessThan(railsAt(0).x - VOLCANO_SITE.x)
  })
})
