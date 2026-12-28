import { describe, expect, it } from 'vitest'
import { DEMO_EYE, buildDemoRide, markerT } from '@/track/elements/demoRide'
import { buildArcTable } from '@/track/arcLength'
import { createSeatPose, seatPose } from '@/track/seatPose.hot'
import { indexAtT } from '@/track/arcLength.hot'
import { trackView } from './riderView'

describe('trackView on a rolling track (#715)', () => {
  it("looks where the seat looks through the demo's loop and rolls", () => {
    const ride = buildDemoRide()
    const table = buildArcTable(ride.curve)
    const pose = createSeatPose()
    for (const kind of ['verticalLoop', 'zeroGRoll', 'heartlineRoll', 'corkscrew'] as const) {
      let worst = 1
      for (let k = 1; k < 20; k++) {
        const t = markerT(ride, kind, k / 20)
        seatPose(ride.curve, table, t, 1, DEMO_EYE, pose)
        const { dir } = trackView(table, indexAtT(table, t), 1)
        worst = Math.min(worst, dir.x * pose.look.x + dir.y * pose.look.y + dir.z * pose.look.z)
      }
      expect(worst, kind).toBeGreaterThan(Math.cos(Math.PI / 180))
    }
  })
})
