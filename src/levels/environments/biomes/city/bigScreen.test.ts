import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { PROFILE_RATE } from '@/track/ridePhysics.hot'
import { PUCK_HALF } from '@/entities/enemies/hoverDroneMotion'
import { LANDMARK_SITE } from './config'
import {
  BIG_SCREEN, SCREEN_NORMAL, FEED_CLEAR, FEED_FOV, FEED_RANGE, HOLD_SECONDS, LOST_SECONDS, STATIC_SECONDS,
  blocksScreen, createFeed, feedFov, feedNear, feedMode, pickDrone, riderSees, screenInView, stepFeed,
  type CarFrame, type DroneSample, type RiderView, type ScreenSight,
} from './bigScreen.hot'

// The car at the origin heading +z.
const car: CarFrame = { position: { x: 0, y: 0, z: 0 }, forward: { x: 0, y: 0, z: 1 } }
const drone = (id: string, x: number, y: number, z: number): DroneSample => ({ id, x, y, z })

// The rider above the car, the screen 400 off facing it.
const sight: ScreenSight = {
  eye: { x: 0, y: 10, z: 0 },
  centre: { x: -400 * SCREEN_NORMAL.x, y: 10, z: -400 * SCREEN_NORMAL.z },
}
const screenAcross = { x: SCREEN_NORMAL.z, z: -SCREEN_NORMAL.x }

describe("the Big Screen's feed (#1409)", () => {
  it('picks the nearest drone within range, on any side of the car', () => {
    const drones = [
      drone('far', 0, 40, FEED_RANGE.max + 50),
      drone('ahead', 30, 30, 150),
      drone('nearer', -20, 25, 90),
      drone('behind', 0, 20, -60), // nearest: it films the car's tail
      drone('too-close', 0, 5, FEED_RANGE.min - 10),
    ]
    expect(pickDrone(car, drones, drones.length)).toBe(3)
    expect(pickDrone(car, drones, 3)).toBe(2) // only the first three listed
    expect(pickDrone(car, drones.slice(0, 1), 1)).toBe(-1)
  })

  it('holds a drone while it lives, even when a nearer one turns up', () => {
    const feed = createFeed()
    const drones = [drone('a', 0, 30, 200)]
    expect(stepFeed(feed, 10, car, drones, 1, null)).toBe(0)
    expect(feed.droneId).toBe('a')
    const more = [drone('b', 0, 30, 60), drone('a', 0, 30, 200)]
    expect(stepFeed(feed, 10.5, car, more, 2, null)).toBe(1)
    expect(stepFeed(feed, 10 + HOLD_SECONDS + 5, car, more, 2, null)).toBe(1)
    expect(feed.cuts).toBe(0)
  })

  it('cuts to static when the feed\'s drone is shot, then picks up the next drone', () => {
    const feed = createFeed()
    const drones = [drone('a', 0, 30, 100), drone('b', 0, 30, 300)]
    stepFeed(feed, 20, car, drones, 2, null)
    expect(feed.droneId).toBe('a')
    // Shot: it may still be listed this frame (its kill pop), but the screen cuts at once
    expect(stepFeed(feed, 21, car, drones, 2, 'a')).toBe(-1)
    expect(feed).toMatchObject({ droneId: null, cuts: 1, kills: 1 })
    expect(feedMode(feed, 21, true)).toBe('static')
    expect(stepFeed(feed, 21 + STATIC_SECONDS / 2, car, drones.slice(1), 1, null)).toBe(-1)
    expect(feedMode(feed, 21 + STATIC_SECONDS / 2, true)).toBe('static')
    expect(stepFeed(feed, 21 + STATIC_SECONDS, car, drones.slice(1), 1, null)).toBe(0)
    expect(feed.droneId).toBe('b')
    expect(feedMode(feed, 21 + STATIC_SECONDS, true)).toBe('live')
  })

  it('a shot at another drone changes nothing', () => {
    const feed = createFeed()
    const drones = [drone('a', 0, 30, 100), drone('b', 0, 30, 300)]
    stepFeed(feed, 5, car, drones, 2, null)
    expect(stepFeed(feed, 5.1, car, drones, 2, 'b')).toBe(0)
    expect(feed.cuts).toBe(0)
  })

  it('a drone that flies off cuts with a glitch, not the static', () => {
    const feed = createFeed()
    stepFeed(feed, 5, car, [drone('a', 0, 30, 100)], 1, null)
    const rest = [drone('b', 0, 30, 300)]
    expect(stepFeed(feed, 6, car, rest, 1, null)).toBe(-1)
    expect(feed).toMatchObject({ cuts: 1, kills: 0, staticUntil: 6 + LOST_SECONDS })
    expect(stepFeed(feed, 6 + LOST_SECONDS, car, rest, 1, null)).toBe(0)
  })

  it('lets a held drone the car has left out of range give way to one in range', () => {
    const feed = createFeed()
    stepFeed(feed, 0, car, [drone('a', 0, 30, 100)], 1, null)
    const passed = [drone('a', 0, 30, -FEED_RANGE.max - 40), drone('b', 0, 30, 150)]
    expect(stepFeed(feed, HOLD_SECONDS / 2, car, passed, 2, null)).toBe(0) // not held long enough yet
    expect(stepFeed(feed, HOLD_SECONDS, car, passed, 2, null)).toBe(1)
    expect(feed).toMatchObject({ droneId: 'b', cuts: 1, kills: 0, staticUntil: 0 })
  })

  it('skips a drone that hides the screen in view when another can film, else takes it (#1520)', () => {
    const drones = [drone('blocker', -100, 10, 100), drone('clear', 120, 30, 150)]
    expect(pickDrone(car, drones, 2)).toBe(0)
    expect(pickDrone(car, drones, 2, sight)).toBe(1)
    expect(pickDrone(car, drones, 1, sight)).toBe(0)
  })

  it('lets a held drone that drifts onto the line give way once held and in view, only to one off it (#1520)', () => {
    const feed = createFeed()
    stepFeed(feed, 0, car, [drone('a', 120, 30, 150)], 1, null, sight)
    const drifted = [drone('a', -100, 10, 100), drone('b', 150, 40, 200)]
    expect(stepFeed(feed, HOLD_SECONDS / 2, car, drifted, 2, null, sight)).toBe(0)
    expect(stepFeed(feed, HOLD_SECONDS, car, drifted, 2, null)).toBe(0)
    expect(stepFeed(feed, HOLD_SECONDS, car, drifted, 2, null, sight)).toBe(1)
    expect(feed).toMatchObject({ droneId: 'b', cuts: 1, staticUntil: 0 })
    const bothOnIt = [drone('b', -100, 10, 100), drone('c', -60, 10, 60)]
    expect(stepFeed(feed, 2 * HOLD_SECONDS, car, bothOnIt, 2, null, sight)).toBe(0)
    expect(feed.cuts).toBe(1)
  })

  // The rider at the car looking down +z: a 60° view, 16:9.
  const view: RiderView = { eye: { x: 0, y: 10, z: 0 }, forward: { x: 0, y: 0, z: 1 }, tanHalfFov: Math.tan(Math.PI / 6), aspect: 16 / 9 }

  it('knows which drones the rider may see: in front and inside the view, widened by the body (#2008)', () => {
    expect(riderSees(view, drone('ahead', 30, 30, 300), PUCK_HALF)).toBe(true)
    expect(riderSees(view, drone('edge', 300, 10, 300), PUCK_HALF)).toBe(true) // 45° off, inside the diagonal
    expect(riderSees(view, drone('beside', 300, 10, 20), PUCK_HALF)).toBe(false)
    expect(riderSees(view, drone('above', 0, 400, 40), PUCK_HALF)).toBe(false)
    expect(riderSees(view, drone('behind', 0, 30, -150), PUCK_HALF)).toBe(false)
  })

  it('puts a drone the rider cannot see on air before one in view, so it films a while before it is a target (#2008)', () => {
    const drones = [drone('seen', 0, 30, 150), drone('chase', 0, 120, -260), drone('beside', 260, 20, 60)]
    expect(pickDrone(car, drones, 3, null, view)).toBe(2) // the nearest unseen
    expect(pickDrone(car, drones, 2, null, view)).toBe(1) // unseen behind the car beats seen in front
    expect(pickDrone(car, drones, 1, null, view)).toBe(0) // in view only when nothing else can film
    expect(pickDrone(car, drones, 3)).toBe(0) // no view given: the nearest
  })

  it('lets a held drone that comes into view give way to an unseen one, only once held (#2008)', () => {
    const feed = createFeed()
    stepFeed(feed, 0, car, [drone('a', 0, 120, -200)], 1, null, null, view)
    const turned = [drone('a', 0, 30, 150), drone('b', 0, 120, -220)]
    expect(stepFeed(feed, HOLD_SECONDS / 2, car, turned, 2, null, null, view)).toBe(0)
    expect(stepFeed(feed, HOLD_SECONDS, car, turned, 2, null, null, view)).toBe(1)
    expect(feed).toMatchObject({ droneId: 'b', cuts: 1, kills: 0, staticUntil: 0 })
    // Both in view: it keeps the one it has
    const both = [drone('b', 0, 30, 150), drone('c', 0, 30, 100)]
    expect(stepFeed(feed, 2 * HOLD_SECONDS, car, both, 2, null, null, view)).toBe(0)
    expect(feed.cuts).toBe(1)
  })

  it('shows the still card with no drone, or with no live picture (the low preset, out of view)', () => {
    const feed = createFeed()
    expect(feedMode(feed, 0, true)).toBe('card')
    stepFeed(feed, 0, car, [drone('a', 0, 30, 100)], 1, null)
    expect(feedMode(feed, 0, false)).toBe('card')
    expect(feedMode(feed, 0, true)).toBe('live')
  })

  it('zooms the lens to frame the car, within its limits', () => {
    const near = feedFov({ x: 0, y: 0, z: 60 }, car.position)
    const far = feedFov({ x: 0, y: 0, z: 300 }, car.position)
    expect(far).toBeLessThan(near)
    expect(feedFov({ x: 0, y: 0, z: 2 }, car.position)).toBe(FEED_FOV.max)
    expect(feedFov({ x: 0, y: 0, z: 5000 }, car.position)).toBe(FEED_FOV.min)
  })

  it('puts the near plane FEED_CLEAR short of the car, cutting away the towers between (#2019)', () => {
    expect(feedNear({ x: 0, y: 0, z: 500 }, car.position)).toBe(500 - FEED_CLEAR)
    expect(feedNear({ x: 0, y: 0, z: 35 }, car.position)).toBe(2)
  })
})

describe("the Big Screen's in-view test (#1409)", () => {
  const centre = { x: 0, y: 50, z: 0 }
  const normal = { x: 1, y: 0, z: 0 }
  const { width, height } = BIG_SCREEN
  const view = (ex: number, ez: number, fx: number, fz: number): RiderView => {
    const n = Math.hypot(fx, fz)
    return { eye: { x: ex, y: 40, z: ez }, forward: { x: fx / n, y: 0, z: fz / n }, tanHalfFov: Math.tan((40 * Math.PI) / 180), aspect: 16 / 9 }
  }

  it('sees the screen head on, and off to the side within the view', () => {
    expect(screenInView(view(400, 0, -1, 0), centre, normal, width, height)).toBe(true)
    expect(screenInView(view(400, -300, -1, 0), centre, normal, width, height)).toBe(true) // ~37° off the heading
  })

  it('not behind the rider, out of the side of the view, edge-on, from behind or out of sight', () => {
    expect(screenInView(view(400, 0, 1, 0), centre, normal, width, height)).toBe(false)
    expect(screenInView(view(200, -800, -1, 0), centre, normal, width, height)).toBe(false) // ~76° off
    expect(screenInView(view(50, -600, 0, 1), centre, normal, width, height)).toBe(false) // nearly edge-on
    expect(screenInView(view(-400, 0, 1, 0), centre, normal, width, height)).toBe(false) // its back
    expect(screenInView(view(3000, 0, -1, 0), centre, normal, width, height)).toBe(false)
  })

  it('passing close by, the screen still counts while any of it can be in view', () => {
    // Beside it, looking along it: the centre is 90° off but the near half fills the side of the view
    expect(screenInView(view(60, 0, 0, 1), centre, normal, width, height)).toBe(true)
  })
})

describe("the Big Screen's line of sight (#1520)", () => {
  const mid = { x: sight.centre.x / 2, y: 10, z: sight.centre.z / 2 }
  const at = (u: number, v: number) => ({ x: mid.x + u * screenAcross.x, y: mid.y + v, z: mid.z + u * screenAcross.z })

  it('a drone on the line, or near enough that its body covers the edge, hides the screen', () => {
    expect(blocksScreen(sight, mid)).toBe(true)
    expect(blocksScreen(sight, at(BIG_SCREEN.width / 4 + 15, 0))).toBe(true)
    expect(blocksScreen(sight, at(0, -(BIG_SCREEN.height / 4 + 15)))).toBe(true)
  })

  it('one to the side, above, behind the screen or behind the rider does not', () => {
    expect(blocksScreen(sight, at(BIG_SCREEN.width / 4 + 25, 0))).toBe(false)
    expect(blocksScreen(sight, at(0, BIG_SCREEN.height / 4 + 25))).toBe(false)
    expect(blocksScreen(sight, { x: sight.centre.x * 1.2, y: 10, z: sight.centre.z * 1.2 })).toBe(false)
    expect(blocksScreen(sight, { x: -mid.x, y: 10, z: -mid.z })).toBe(false)
  })
})

describe("the Big Screen's place on level 7's ride (#1409)", () => {
  const track = shippedLevel('level7').track
  const curve = createTrackCurve(track)
  const table = buildArcTable(curve)
  const profile = rideProfile(table, rideModel(track, table), 40)
  // The city's ground is flat at 0 round the hero tower
  const centre = { x: LANDMARK_SITE.x + BIG_SCREEN.x, y: BIG_SCREEN.y, z: LANDMARK_SITE.z + BIG_SCREEN.z }
  const riderAt = (second: number): RiderView => {
    const u = profile[Math.round(second * PROFILE_RATE)] / table.length
    const p = curve.getPointAt(u)
    const t = curve.getTangentAt(u)
    return { eye: { x: p.x, y: p.y + 6, z: p.z }, forward: { x: t.x, y: t.y, z: t.z }, tanHalfFov: Math.tan((40 * Math.PI) / 180), aspect: 16 / 9 }
  }

  it('faces the rider all the way down the street before the helix', () => {
    for (let second = 23; second <= 29; second++) {
      expect(screenInView(riderAt(second), centre, SCREEN_NORMAL, BIG_SCREEN.width, BIG_SCREEN.height), `${second} s`).toBe(true)
    }
  })

  it('hangs well clear of the rails', () => {
    const normal = SCREEN_NORMAL
    const { width, height } = BIG_SCREEN
    let nearest = Infinity
    for (let i = 0; i <= 4000; i++) {
      const p = curve.getPointAt(i / 4000)
      const dx = p.x - centre.x
      const dz = p.z - centre.z
      const across = Math.max(0, Math.abs(dx * -normal.z + dz * normal.x) - width / 2)
      const up = Math.max(0, Math.abs(p.y - centre.y) - height / 2)
      nearest = Math.min(nearest, Math.hypot(dx * normal.x + dz * normal.z, across, up))
    }
    expect(nearest).toBeGreaterThan(60)
  })
})
