import { describe, expect, it } from 'vitest'
import { FLAGS, FLAG_SWING, flagPose, type FlagPose } from './gustTells'

/** Where a flag's cloth points (unit, world) at a pose: +x turned by `yaw` about up, then `droop` below the horizontal. */
function cloth({ yaw, droop }: FlagPose) {
  return { x: Math.cos(droop) * Math.cos(yaw), y: -Math.sin(droop), z: -Math.cos(droop) * Math.sin(yaw) }
}

describe('crosswind windsocks (#1468)', () => {
  it('hang limp between gusts and keep their heading', () => {
    const pose = flagPose(0, 1, 0, 3, 0, { yaw: 0.7, droop: 0 })
    expect(pose.yaw).toBe(0.7)
    expect(pose.droop).toBeCloseTo(FLAG_SWING.limp)
    expect(cloth(pose).y).toBeLessThan(-0.95)
  })

  it('stream downwind along the camera right, rising with the gust', () => {
    // A camera looking down -z has its right along +x; one turned to look down +x has it along +z.
    for (const [rx, rz] of [[1, 0], [0, 1], [0.6, -0.8]]) {
      for (const wind of [1, -1]) {
        const c = cloth(flagPose(wind, rx * 3, rz * 3, 0, 0, { yaw: 0, droop: 0 }))
        const plan = Math.hypot(c.x, c.z)
        expect((c.x * rx + c.z * rz) / plan).toBeCloseTo(Math.sign(wind))
        expect(c.y).toBeGreaterThan(-Math.sin(FLAG_SWING.streaming + FLAG_SWING.flutter) - 1e-9)
      }
    }
    const half = flagPose(0.5, 1, 0, 0, 0, { yaw: 0, droop: 0 }).droop
    expect(half).toBeLessThan(FLAG_SWING.limp)
    expect(half).toBeGreaterThan(FLAG_SWING.streaming + FLAG_SWING.flutter)
  })

  it('hang clear of what their staffs stand on', () => {
    expect(FLAGS.length).toBeGreaterThanOrEqual(5)
    for (const f of FLAGS) expect(f.y - f.length).toBeGreaterThan(f.base)
  })
})
