import { describe, expect, it } from 'vitest'
import { TOUCH_ASSIST_RADIUS_PX } from '@/combat/aimAssist'
import { BASE_VERTICAL_FOV } from '@/track/cameraFov.hot'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import type { ArcTable } from '@/track/arcLength'
import {
  CARRION, CARRION_STAGE, answerKill, atSupper, busy, carrionPose, createCarrion, postCrow, ringSpacing, slotClear,
  type Carrion, type CarrionGround, type CarrionPose,
} from './carrion.hot'

const flat: CarrionGround = { tracks: [], keepOff: [], groundAt: () => 0 }
/** Posted at `at` (game seconds): a crow alive at the kills below, which come at 0–10 s. */
const crow = (x: number, y: number, z: number, fleeing = false, at = 0): Carrion => {
  const c = createCarrion(0)
  postCrow(c, x, y, z, fleeing, at)
  return c
}
/** Rails straight along x at z = 0, sampled every 2 units from -2000 to 2000. */
function straightTrack(): ArcTable {
  const count = 2001
  const x = new Float64Array(count)
  for (let i = 0; i < count; i++) x[i] = -2000 + 2 * i
  const zero = new Float64Array(count)
  return { count, t: zero, s: x, x, y: zero, z: zero, length: 4000 }
}
const pose = (): CarrionPose => ({ x: 0, y: 0, z: 0, heading: 0 })
const { spiralSeconds, groundSeconds, liftSeconds } = CARRION

describe('carrion: crows answer a scorpion kill (#1366)', () => {
  it('the nearest free crows within reach answer, no more than `answer`', () => {
    const near = [100, 200, 300, 400, 500].map((d) => crow(d, 150, 0))
    const far = crow(CARRION.reach + 50, 0, 0)
    expect(answerKill(0, 0, 0, flat, [...near, far])).toBe(CARRION.answer)
    expect(near.slice(0, CARRION.answer).every((c) => busy(c, 0))).toBe(true)
    expect(busy(near[4], 0)).toBe(false)
    expect(busy(far, 0)).toBe(false)
  })

  it('is at its supper from the spiral down until it lifts off', () => {
    const { none, spiral, ground, lift } = CARRION_STAGE
    expect([none, spiral, ground, lift].map(atSupper)).toEqual([false, true, true, false])
  })

  it('a crow already fleeing, one still flying in and one down at another kill do not answer', () => {
    const fleeing = crow(50, 100, 0, true, 10)
    const entering = createCarrion(0)
    const down = crow(60, 100, 0, false, 9)
    answerKill(500, 500, 9, flat, [down])
    expect(answerKill(0, 0, 10, flat, [fleeing, entering, down])).toBe(0)
    expect(busy(fleeing, 10) || busy(entering, 10)).toBe(false)
    // Once it has lifted off (and posts again), it answers again.
    const end = 9 + spiralSeconds + groundSeconds + liftSeconds
    postCrow(down, 60, 100, 0, false, end)
    expect(answerKill(0, 0, end, flat, [down])).toBe(1)
  })

  it('a crow that stopped posting (shot: its FlapBird stays mounted) does not answer', () => {
    const shot = crow(50, 100, 0, false, 2)
    const alive = crow(300, 100, 0, false, 10)
    expect(answerKill(0, 0, 10, flat, [shot, alive])).toBe(1)
    expect(busy(shot, 10)).toBe(false)
    expect(busy(alive, 10)).toBe(true)
  })

  it('a kill 60 off a straight track lands every crow clear of the rails, fewer when the ring cannot clear them', () => {
    const ground: CarrionGround = { tracks: [buildTrackIndex(straightTrack())], keepOff: [], groundAt: () => 0 }
    for (const side of [60, -60, 130]) {
      const cs = [crow(400, 150, side), crow(-400, 150, side), crow(0, 150, side + 400), crow(0, 150, side - 400), crow(300, 150, side + 300)]
      const n = answerKill(0, side, 0, ground, cs)
      const down = cs.filter((c) => busy(c, 0))
      expect(down.length).toBe(n)
      expect(n).toBeGreaterThan(0)
      // Every spot stands clear of the rails (and so `trackClearance` off them in plan), and spots never share one.
      expect(down.every((c) => Math.abs(side + CARRION.ring * Math.sin(c.slot)) >= CARRION.trackClearance)).toBe(true)
      expect(down.every((c) => slotClear(0, side, c.slot, ground))).toBe(true)
      expect(new Set(down.map((c) => Math.round(Math.cos(c.slot) * 1000) + ',' + Math.round(Math.sin(c.slot) * 1000))).size).toBe(n)
    }
    // Far off the track the whole ring lands.
    const cs = [crow(400, 150, 600), crow(-400, 150, 600), crow(0, 150, 1000), crow(0, 150, 200)]
    expect(answerKill(0, 600, 0, ground, cs)).toBe(CARRION.answer)
  })

  it('a ring spot inside a landmark is never landed on', () => {
    const ground: CarrionGround = { tracks: [], keepOff: [{ x: 100, z: 0, r: 60 }], groundAt: () => 0 }
    const cs = [crow(400, 150, 0), crow(-400, 150, 0), crow(0, 150, 400), crow(0, 150, -400)]
    const n = answerKill(0, 0, 0, ground, cs)
    expect(n).toBeGreaterThan(0)
    expect(cs.filter((c) => busy(c, 0)).every((c) => Math.hypot(CARRION.ring * Math.cos(c.slot) - 100, CARRION.ring * Math.sin(c.slot)) >= 60)).toBe(true)
  })

  it('spirals down from where it was to its spot on the ring, stands there, then lifts off to its height', () => {
    const c = crow(800, 200, 0)
    answerKill(0, 0, 0, { ...flat, groundAt: () => 5 }, [c])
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
