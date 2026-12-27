import { beforeEach, describe, expect, it } from 'vitest'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { thrownAllies } from '@/levels/scoring'
import {
  AMMO_STAGE, BRUTE_THROW, THROWING, ammoPose, createAmmo, createThrower, dropThrow, endThrow, inFlight, mayThrow,
  pickAmmo, postAmmo, startThrow, takeSplat, windUp, type Ammo, type CameraFrame, type Thrower,
} from './bruteThrow.hot'
import { aimPoint } from '@/entities/bosses/bossProjectile.hot'

const T = BRUTE_THROW
const snowman = (x: number, z: number, at = 0, sinking = false): Ammo => {
  const a = createAmmo()
  postAmmo(a, { x, y: 26, z }, sinking, at)
  return a
}
const brute = (x = 0, z = 0): Thrower => {
  const t = createThrower()
  Object.assign(t, { x, y: 36, z })
  return t
}
/** A camera at (x, 30, z) looking down −z: right is +x, up is +y. */
const camera = (x: number, z: number): CameraFrame => ({ position: { x, y: 30, z }, right: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 } })
const point = () => ({ x: 0, y: 0, z: 0 })

beforeEach(() => {
  THROWING.current = null
})

describe('throws allies: a brute hurls a snowman at the car (#1609)', () => {
  it('picks the nearest walking snowman within reach, never a sinking, gone or busy one', () => {
    const near = snowman(200, 0)
    const nearer = snowman(0, 150)
    const sinking = snowman(50, 0, 0, true)
    const stale = snowman(60, 0, -1)
    const far = snowman(T.reach + 10, 0)
    expect(pickAmmo(brute(), 0, [near, nearer, sinking, stale, far])).toBe(nearer)
    nearer.stage = AMMO_STAGE.lift
    expect(pickAmmo(brute(), 0, [near, nearer, sinking, stale, far])).toBe(near)
    expect(pickAmmo(brute(), 0, [sinking, stale, far])).toBeNull()
  })

  it('throws only when the rider sees it, in range, one throw at a time and once a brute', () => {
    const t = brute()
    expect(mayThrow(t, (T.near + T.far) / 2, false)).toBe(false)
    expect(mayThrow(t, T.near - 1, true)).toBe(false)
    expect(mayThrow(t, T.far + 1, true)).toBe(false)
    expect(mayThrow(t, T.near, true)).toBe(true)

    const a = snowman(100, 0)
    expect(startThrow(t, 0, [a])).toBe(true)
    expect(mayThrow(brute(500, 0), T.near, true)).toBe(false)

    // Through to the splat: the next brute may throw, this one never again.
    const cam = camera(0, 1000)
    const end = T.fetchSeconds + T.windUpSeconds + T.lob.flightS
    for (let time = 0; time <= end + 0.05; time += 1 / 60) ammoPose(a, time, cam, 26, point())
    expect(THROWING.current).toBeNull()
    expect(mayThrow(brute(500, 0), T.near, true)).toBe(true)
    expect(mayThrow(t, T.near, true)).toBe(false)
  })

  it('starts no new throw while the Yeti holds them (#2261)', () => {
    THROWING.held = true
    expect(mayThrow(brute(), T.near, true)).toBe(false)
    THROWING.held = false
    expect(mayThrow(brute(), T.near, true)).toBe(true)
  })

  it('hops to the brute, is lifted overhead over ~0.8 s, then flies', () => {
    const t = brute(0, 0)
    const a = snowman(300, 0)
    startThrow(t, 0, [a])
    const cam = camera(0, 1000)
    const out = point()
    expect(ammoPose(a, 0.25, cam, 26, out)).toBe(AMMO_STAGE.fetch)
    expect(out.x).toBeGreaterThan(0)
    expect(out.x).toBeLessThan(300)

    const lifting = T.fetchSeconds + 0.01
    expect(ammoPose(a, lifting, cam, 26, out)).toBe(AMMO_STAGE.lift)
    expect(T.windUpSeconds).toBeCloseTo(0.8)
    expect(windUp(t, lifting)).toBeLessThan(0.05)
    const low = out.y
    expect(ammoPose(a, T.fetchSeconds + T.windUpSeconds - 0.01, cam, 26, out)).toBe(AMMO_STAGE.lift)
    expect(out.y).toBeGreaterThan(low + 50)
    expect(out.y).toBeCloseTo(36 + T.holdUp, -1)
    expect(out.x).toBe(0)

    expect(ammoPose(a, T.fetchSeconds + T.windUpSeconds + 0.01, cam, 26, out)).toBe(AMMO_STAGE.flight)
    expect(inFlight(a)).toBe(true)
    expect(t.threw).toBe(true)
  })

  it("its lob lands beside the car where the car is at the flight's end, not where it was at the throw", () => {
    const t = brute(0, 0)
    const a = snowman(100, 0)
    startThrow(t, 0, [a])
    const release = T.fetchSeconds + T.windUpSeconds
    const speed = 300
    const cam = camera(0, 1200)
    const out = point()
    let splats = 0
    for (let time = 0; time < release + T.lob.flightS - 0.005; time += 1 / 120) {
      cam.position.z = 1200 - speed * time
      ammoPose(a, time, cam, 26, out)
      if (takeSplat(a)) splats++
    }
    const time = release + T.lob.flightS
    cam.position.z = 1200 - speed * time
    ammoPose(a, time, cam, 26, out)
    if (takeSplat(a)) splats++
    const landing = aimPoint(point(), cam.position, cam.right, cam.up, a.side, T.lob)
    expect(Math.hypot(out.x - landing.x, out.y - landing.y, out.z - landing.z)).toBeLessThan(1)
    // Beside and below the eye, never through it.
    expect(Math.hypot(out.x - cam.position.x, out.z - cam.position.z)).toBeGreaterThan(T.lob.side - 1)
    expect(out.y).toBeLessThan(cam.position.y)
    expect(splats).toBe(1)
    expect(takeSplat(a)).toBe(false)
    expect(ammoPose(a, time + T.lob.flightS * T.lob.overshoot + 0.01, cam, 26, out)).toBe(AMMO_STAGE.spent)
  })

  it('splats once even when one long frame carries it past the camera and out (#1634)', () => {
    const a = snowman(100, 0)
    startThrow(brute(0, 0), 0, [a])
    const cam = camera(0, 1200)
    const release = T.fetchSeconds + T.windUpSeconds
    ammoPose(a, release + 0.1, cam, 26, point())
    expect(ammoPose(a, release + T.lob.flightS * (1 + T.lob.overshoot) + 0.1, cam, 26, point())).toBe(AMMO_STAGE.spent)
    expect(takeSplat(a)).toBe(true)
  })

  it('passes the camera on the side of the view the brute stands on', () => {
    const left = brute(-400, 0)
    const a = snowman(-350, 0)
    startThrow(left, 0, [a])
    ammoPose(a, T.fetchSeconds + T.windUpSeconds + 0.01, camera(0, 1000), 26, point())
    expect(a.side).toBe(-1)
  })

  it('a brute shot during the wind-up drops its snowman, which lands and walks on', () => {
    const t = brute(0, 0)
    const a = snowman(100, 0)
    startThrow(t, 0, [a])
    const cam = camera(0, 1000)
    const out = point()
    const shotAt = T.fetchSeconds + T.windUpSeconds / 2
    ammoPose(a, shotAt, cam, 26, out)
    dropThrow(t, shotAt)
    expect(THROWING.current).toBeNull()
    expect(t.ammo).toBeNull()
    expect(ammoPose(a, shotAt + T.dropSeconds / 2, cam, 26, out)).toBe(AMMO_STAGE.drop)
    expect(out.y).toBeGreaterThan(26)
    ammoPose(a, shotAt + T.dropSeconds, cam, 26, out)
    expect(out.y).toBeCloseTo(26)
    expect(a.stage).toBe(AMMO_STAGE.free)
    expect(t.threw).toBe(false)
  })

  it('a snowman shot in flight ends the throw; a brute shot after the release lets it fly on', () => {
    const t = brute(0, 0)
    const a = snowman(100, 0)
    startThrow(t, 0, [a])
    const flying = T.fetchSeconds + T.windUpSeconds + 0.2
    ammoPose(a, flying, camera(0, 1000), 26, point())
    dropThrow(t, flying)
    expect(inFlight(a)).toBe(true)
    endThrow(a)
    expect(THROWING.current).toBeNull()
  })

  it("level 4 has snowmen to throw with its brutes, and the server's limits count one throw a brute", () => {
    const level4 = getLevelConfig('level4')!
    const brutes = level4.enemies.find((w) => w.type === 'snowmanBrute')!
    expect(level4.enemies.some((w) => w.type === 'snowman' && w.spawnDelay === brutes.spawnDelay)).toBe(true)
    expect(thrownAllies(level4.enemies)).toBe(brutes.count)
  })
})
