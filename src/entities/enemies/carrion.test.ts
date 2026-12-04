import { describe, expect, it } from 'vitest'
import { TOUCH_ASSIST_RADIUS_PX } from '@/combat/aimAssist'
import { BASE_VERTICAL_FOV } from '@/track/cameraFov.hot'
import { CARRION, CARRION_STAGE, answerKill, busy, carrionPose, createCarrion, postCrow, ringSpacing, type Carrion, type CarrionPose } from './carrion.hot'

const flat = () => 0
const crow = (x: number, y: number, z: number, fleeing = false): Carrion => {
  const c = createCarrion(0)
  postCrow(c, x, y, z, fleeing)
  return c
}
const pose = (): CarrionPose => ({ x: 0, y: 0, z: 0, heading: 0 })
const { spiralSeconds, groundSeconds, liftSeconds } = CARRION

describe('carrion: crows answer a scorpion kill (#1366)', () => {
  it('the nearest free crows within reach answer, no more than `answer`', () => {
    const near = [100, 200, 300, 400, 500].map((d) => crow(d, 150, 0))
    const far = crow(CARRION.reach + 50, 0, 0)
    expect(answerKill(0, 0, 10, flat, [...near, far])).toBe(CARRION.answer)
    expect(near.slice(0, CARRION.answer).every((c) => busy(c, 10))).toBe(true)
    expect(busy(near[4], 10)).toBe(false)
    expect(busy(far, 10)).toBe(false)
  })

  it('a crow already fleeing, one still flying in and one down at another kill do not answer', () => {
    const fleeing = crow(50, 100, 0, true)
    const entering = createCarrion(0)
    const down = crow(60, 100, 0)
    answerKill(500, 500, 9, flat, [down])
    expect(answerKill(0, 0, 10, flat, [fleeing, entering, down])).toBe(0)
    expect(busy(fleeing, 10) || busy(entering, 10)).toBe(false)
    // Once it has lifted off, it answers again.
    expect(answerKill(0, 0, 9 + spiralSeconds + groundSeconds + liftSeconds, flat, [down])).toBe(1)
  })

  it('spirals down from where it was to its spot on the ring, stands there, then lifts off to its height', () => {
    const c = crow(800, 200, 0)
    answerKill(0, 0, 0, () => 5, [c])
    const out = pose()
    expect(carrionPose(c, 0, out)).toBe(CARRION_STAGE.spiral)
    expect(out.x).toBeCloseTo(800)
    expect(out.y).toBeCloseTo(200)
    expect(carrionPose(c, spiralSeconds / 2, out)).toBe(CARRION_STAGE.spiral)
    expect(Math.hypot(out.x, out.z)).toBeLessThan(800)
    expect(out.y).toBeLessThan(200)
    expect(carrionPose(c, spiralSeconds + 0.01, out)).toBe(CARRION_STAGE.ground)
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(CARRION.ring)
    expect(out.y).toBeGreaterThanOrEqual(5 + CARRION.perch)
    expect(out.y).toBeLessThanOrEqual(5 + CARRION.perch + CARRION.hop)
    // Facing the body.
    expect(Math.cos(out.heading) * out.x + Math.sin(out.heading) * out.z).toBeLessThan(0)
    const end = spiralSeconds + groundSeconds + liftSeconds
    expect(carrionPose(c, end - 0.001, out)).toBe(CARRION_STAGE.lift)
    expect(out.y).toBeCloseTo(200, 0)
    expect(carrionPose(c, end, out)).toBe(CARRION_STAGE.none)
  })

  it('takes its spot round the kill in the order the crows stand round it, at least half a turn round on the way', () => {
    const cs = [crow(0, 100, 400), crow(400, 100, 0), crow(-400, 100, 0), crow(0, 100, -400)]
    answerKill(0, 0, 0, flat, cs)
    const slots = cs.map((c) => c.slot)
    expect(new Set(slots.map((s) => Math.round(((s % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) * 100))).size).toBe(4)
    for (const c of cs) expect(c.sweep).toBeGreaterThanOrEqual(CARRION.minSweep)
  })

  it("the ring's crows never sit in one aim-assist circle from a kill 500 units off", () => {
    // The challenge gate's circle (44 px of a 720 px view at the base field of view) in units at that distance.
    const assist = 500 * Math.tan(((BASE_VERTICAL_FOV / 2) * Math.PI) / 180) * (TOUCH_ASSIST_RADIUS_PX / 360)
    expect(ringSpacing()).toBeGreaterThan(2 * assist)
  })
})
