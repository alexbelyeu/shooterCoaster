import { describe, expect, it } from 'vitest'
import { LIGHTHOUSE } from './config'
import { CAP_BASE_Y, CAP_RADIUS, CAP_TIP_Y, FLAGS, FLAG_SWING, flagPose, type Flag, type FlagPose } from './gustTells'

/** Where a flag's cloth points (unit, world) at a pose: +x turned by `yaw` about up, then `droop` below the horizontal. */
function cloth({ yaw, droop }: FlagPose) {
  return { x: Math.cos(droop) * Math.cos(yaw), y: -Math.sin(droop), z: -Math.cos(droop) * Math.sin(yaw) }
}

/** The cloth's surface at a pose (`skyGeometry.ts` `flagCloth`: a cone 0.16 × its length wide at the hoist, to a point). */
function* clothPoints(f: Flag, { yaw, droop }: FlagPose) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cd = Math.cos(droop), sd = Math.sin(droop)
  for (let i = 0; i <= 16; i++) {
    const s = (i / 16) * f.length
    const r = 0.16 * (f.length - s)
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2
      const ly = Math.cos(a) * r, lz = Math.sin(a) * r * f.flat
      yield {
        x: f.x + s * cy * cd + ly * cy * sd + lz * sy,
        y: f.y - s * sd + ly * cd,
        z: f.z - s * sy * cd - ly * sy * sd + lz * cy,
      }
    }
  }
}

describe('crosswind windsocks (#1468)', () => {
  it('stream clear of the lighthouse cap and the pennant staff on its tip at every heading and strength (#1530)', () => {
    const near = FLAGS.filter((f) => Math.hypot(f.x - LIGHTHOUSE.x, f.z - LIGHTHOUSE.z) < LIGHTHOUSE.radius * 2)
    const onCap = near.filter((f) => f.x === LIGHTHOUSE.x && f.z === LIGHTHOUSE.z)
    const staff = Math.max(...onCap.map((f) => f.length * 0.035))
    const off = near.filter((f) => !onCap.includes(f))
    expect(off.length).toBeGreaterThan(0)
    const pose: FlagPose = { yaw: 0, droop: 0 }
    let worst = Infinity
    for (const f of off) {
      for (let h = 0; h < 72; h++) {
        const heading = (h / 72) * Math.PI * 2
        for (const wind of [0.05, 0.2, 0.4, 0.6, 0.8, 1]) {
          for (let t = 0; t < 8; t++) {
            flagPose(wind, Math.cos(heading), Math.sin(heading), (t / 8) * ((Math.PI * 2) / FLAG_SWING.rate), f.phase, pose)
            for (const p of clothPoints(f, pose)) {
              const out = Math.hypot(p.x - LIGHTHOUSE.x, p.z - LIGHTHOUSE.z)
              if (p.y >= CAP_BASE_Y && p.y <= CAP_TIP_Y) worst = Math.min(worst, out - (CAP_RADIUS * (CAP_TIP_Y - p.y)) / (CAP_TIP_Y - CAP_BASE_Y))
              if (onCap.some((c) => p.y >= c.base && p.y <= c.y)) worst = Math.min(worst, out - staff)
            }
          }
        }
      }
    }
    expect(worst).toBeGreaterThan(1)
  })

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
