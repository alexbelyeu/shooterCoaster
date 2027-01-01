import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { bossMaxScore, currentPhase, applyHit, createBossState, exposedWeakPoints } from './bossModel'
import { HELICOPTER } from './bossSpecs'
import {
  BEAM, CLIMB_OUT, FACE_DOWN, FAILING_AT, FIRE_AT, HELI, HELI_FALL, HUB_LUNGE, LAMP_DODGE, LUNGE_PITCH, LIMP, ROOF_ORBIT, ROOF_STATIONS, STATIONS, TAIL_LOST_WOBBLE, anchorAt, beamSpot,
  climbFloor, climbOutHeight, damageStage, dropInHeight, faceDown, fallOut, fallSpin, heliPose, hubShut, lungePitch, orbitAt, orbitWeight, roofStation, spotAt,
  TAIL_ON, takeStation, turnCircle, type BeamSpot, type HeliPose, type TurnCircle,
} from './helicopterMotion.hot'
import { fallDrop as fallDropUnder, lookSlope } from './bossAim.hot'
import { buildArcTable } from '@/track/arcLength'
import { indexAtT, tAtDistance } from '@/track/arcLength.hot'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { PROFILE_RATE } from '@/track/ridePhysics.hot'
import { shippedLevel } from '@/levels/shippedLevels'

const fallDrop = (t: number) => fallDropUnder(t, HELI_FALL.gravity)

const pose = (): HeliPose => ({ dy: 0, pitch: 0, roll: 0, yaw: 0, drop: 0 })
const times = (from: number, to: number, step = 0.05) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step)

describe('the Helicopter spec', () => {
  it('the searchlight and the tail rotor first (9 and 3 hp, 60 each), then the hub (12 hp); 400 for bringing it down', () => {
    let state = createBossState(HELICOPTER)
    expect(exposedWeakPoints(state).map((w) => w.id).sort()).toEqual(['searchlight', 'tail-rotor'])
    for (const id of [...Array<string>(9).fill('searchlight'), ...Array<string>(3).fill('tail-rotor')]) state = applyHit(state, id)
    expect(currentPhase(state)).toBe(1)
    expect(exposedWeakPoints(state).map((w) => w.id)).toEqual(['hub'])
    expect(HELICOPTER.weakPoints.find((w) => w.id === 'hub')!.hp).toBe(12)
    expect(bossMaxScore(HELICOPTER)).toBe(60 + 60 + 400)
  })
})

describe('the Helicopter fights back (#1059)', () => {
  it('turns to face the rider, then shows its hub only in its lunges, nose down', () => {
    const { first, openS, period } = HUB_LUNGE
    expect(hubShut(first - 0.01)).toBe(true)
    expect(hubShut(first + 0.01)).toBe(false)
    expect(hubShut(first + openS + 0.01)).toBe(true)
    expect(hubShut(first + period + 0.01)).toBe(false)
    expect(lungePitch(first)).toBe(0)
    expect(lungePitch(first + openS / 2)).toBeCloseTo(LUNGE_PITCH)
    expect(lungePitch(first + openS + 0.1)).toBe(0)
  })
})

describe('the Helicopter breaks up (#2651)', () => {
  it('goes through a place and a smoke rate for each loss, either part first, then its fire and its last stretch', () => {
    expect(damageStage(false, false, 1)).toBe(0)
    expect(damageStage(true, false, 1)).toBe(1)
    expect(damageStage(false, true, 1)).toBe(1)
    expect(damageStage(true, true, 1)).toBe(2)
    expect(damageStage(true, true, FIRE_AT)).toBe(3)
    expect(damageStage(true, true, FAILING_AT)).toBe(4)
    expect(STATIONS).toHaveLength(5)
    expect(LIMP.smokeEvery).toHaveLength(STATIONS.length)
  })

  it('comes closer with every part it loses and never as far off again', () => {
    expect(STATIONS[1].near).toBeLessThan(STATIONS[0].near)
    for (const s of STATIONS.slice(2)) expect(s.near).toBeLessThan(STATIONS[1].near)
  })

  it('stands beside the rails, its cabin whole on an upright phone, on a level look and up the climb (#2900)', () => {
    const phoneHalfWidth = Math.tan((40 * Math.PI) / 180) * (390 / 844)
    const cabinHalfWidth = 48
    const cam = new THREE.Vector3()
    const at = new THREE.Vector3()
    const h = { x: 0, z: -1 }
    for (const slope of [0, Math.tan((70 * Math.PI) / 180)]) {
      const look = new THREE.Vector3(0, slope, -1).normalize()
      for (const s of [...STATIONS.slice(1), LAMP_DODGE]) {
        takeStation(anchorAt(at, cam, h, 0, () => -1e4, slope), cam, h, slope, s)
        const depth = at.dot(look)
        expect((at.x + cabinHalfWidth) / depth, `right edge, near ${s.near}`).toBeLessThan(0)
        expect((at.x - cabinHalfWidth) / depth, `left edge, near ${s.near}`).toBeGreaterThan(-phoneHalfWidth)
      }
    }
  })

  it('moves up the frame by `up` with the look level or up a climb, never further off for it', () => {
    const cam = new THREE.Vector3()
    const h = { x: 0, z: -1 }
    for (const slope of [0, 1, 3]) {
      const look = new THREE.Vector3(0, slope, -1).normalize()
      const from = anchorAt(new THREE.Vector3(), cam, h, 0, () => -1e4, slope)
      const moved = takeStation(from.clone(), cam, h, slope, { near: 1, side: 0, up: 50 }).sub(from)
      expect(moved.length()).toBeCloseTo(50, 6)
      expect(moved.dot(look)).toBeCloseTo(0, 6)
    }
  })

  it('flies tail first until it loses its tail rotor, the rotor beside its cabin towards the rails', () => {
    const tail = new THREE.Vector3(...HELICOPTER.weakPoints.find((w) => w.id === 'tail-rotor')!.offset)
    tail.applyAxisAngle(new THREE.Vector3(0, 1, 0), TAIL_ON)
    expect(tail.z, 'towards the rider').toBeGreaterThan(100)
    const far = STATIONS[0].near * HELI.ahead
    const cabinHalfWidth = 48
    expect(tail.x / (far - tail.z)).toBeGreaterThan(1.3 * (cabinHalfWidth / far))
  })
})

describe('the Helicopter motion', () => {
  it('bobs, tilts and banks a little while it fights', () => {
    const p = pose()
    let maxDy = 0
    for (const t of times(0, 40)) {
      heliPose(p, t, false, -1)
      maxDy = Math.max(maxDy, Math.abs(p.dy))
      expect(p.pitch).toBeGreaterThan(0)
      expect(p.drop).toBe(0)
    }
    expect(maxDy).toBeGreaterThan(8)
    expect(maxDy).toBeLessThanOrEqual(16)
  })

  it('wobbles about its yaw once its tail rotor is gone', () => {
    const p = pose()
    const swing = (tailLost: boolean) => {
      let lo = Infinity
      let hi = -Infinity
      for (const t of times(10, 14)) {
        heliPose(p, t, tailLost, -1)
        lo = Math.min(lo, p.yaw)
        hi = Math.max(hi, p.yaw)
      }
      return hi - lo
    }
    expect(swing(true)).toBeGreaterThan(swing(false) + TAIL_LOST_WOBBLE.amplitude)
  })

  it('drops in from above its anchor, starting in the tell', () => {
    expect(dropInHeight(-HELICOPTER.tell.seconds)).toBe(HELI.dropIn)
    expect(dropInHeight(-HELI.dropLead)).toBe(HELI.dropIn)
    // Arriving it is most of the way down, so its first weak points are soon near the middle of the view (#2259)
    expect(dropInHeight(0)).toBeGreaterThan(0)
    expect(dropInHeight(0)).toBeLessThan(HELI.dropIn / 2)
    expect(dropInHeight(HELI.dropSeconds - HELI.dropLead)).toBeCloseTo(0, 6)
    expect(dropInHeight(30)).toBe(0)
  })

  it('on its defeat spins up and falls out of view before it leaves, faster and faster', () => {
    expect(fallSpin(0)).toBe(0)
    expect(fallDrop(0)).toBe(0)
    let lastSpin = 0
    let lastDrop = 0
    let lastRate = 0
    for (const t of times(0.05, HELI_FALL.exitSeconds)) {
      const spin = fallSpin(t)
      const drop = fallDrop(t)
      expect(spin).toBeGreaterThan(lastSpin)
      expect(drop).toBeGreaterThan(lastDrop)
      expect(spin - lastSpin).toBeGreaterThanOrEqual(lastRate - 1e-9)
      lastRate = spin - lastSpin
      lastSpin = spin
      lastDrop = drop
    }
    // Continuous where the spin's ramp ends.
    expect(fallSpin(HELI_FALL.spinRamp + 1e-6)).toBeCloseTo(fallSpin(HELI_FALL.spinRamp - 1e-6), 4)
    // From its lowest hover over the street it reaches the street well before it is gone.
    expect(fallDrop(HELI_FALL.exitSeconds * 0.7)).toBeGreaterThan(HELI.minClearance)
    const p = heliPose(pose(), 20, true, 2)
    expect(p.drop).toBe(fallDrop(2))
    expect(p.pitch).toBeCloseTo(HELI_FALL.pitch, 5)
  })

  it('sweeps its searchlight across the street ahead of the rider, and brings it in from off the side in the tell', () => {
    const s: BeamSpot = { ahead: 0, side: 0 }
    let left = Infinity
    let right = -Infinity
    for (const t of times(0, 20)) {
      beamSpot(s, t)
      expect(s.ahead).toBeGreaterThanOrEqual(BEAM.ahead - BEAM.aheadSwing)
      expect(s.ahead).toBeLessThan(HELI.ahead)
      expect(Math.abs(s.side - BEAM.middle)).toBeLessThanOrEqual(BEAM.side)
      left = Math.min(left, s.side)
      right = Math.max(right, s.side)
    }
    expect(right - left).toBeGreaterThan(1.8 * BEAM.side)
    expect(Math.abs(beamSpot(s, 0, 0).side)).toBeGreaterThan(BEAM.tellSide * 0.9)
    expect(Math.abs(beamSpot(s, 0, 0.5).side)).toBeLessThan(BEAM.tellSide * 0.9)
    expect(beamSpot(s, 1, 1).side).toBe(beamSpot(s, 1).side)
  })

  it('brings its searchlight in at the car as it dodges, still left of the rails at the middle of its sweep (#3277)', () => {
    const s: BeamSpot = { ahead: 0, side: 0 }
    for (const t of times(0, 20)) {
      const { ahead } = beamSpot(s, t)
      expect(beamSpot(s, t, 1, 1).ahead).toBeLessThan(0.7 * ahead)
      expect(s.ahead).toBeGreaterThan(100)
    }
    expect(beamSpot(s, 0, 1, 1).side).toBeLessThan(0)
  })
  it('hovers ahead of the camera on the rider\'s heading, within `side` of it, above the camera and clear of the street', () => {
    const cam = new THREE.Vector3(40, 120, -300)
    const out = new THREE.Vector3()
    const ground = (x: number, z: number) => 60 + 0.2 * x + 0.1 * z
    let minAhead = Infinity
    let maxAhead = -Infinity
    let minSide = Infinity
    let maxSide = -Infinity
    let minAbove = Infinity
    let minClear = Infinity
    for (const a of [0, 0.7, 2, Math.PI, 4.5]) {
      const h = { x: Math.sin(a), z: -Math.cos(a) }
      for (const t of times(0, 40, 0.25)) {
        anchorAt(out, cam, h, t, ground)
        const dx = out.x - cam.x
        const dz = out.z - cam.z
        minAhead = Math.min(minAhead, dx * h.x + dz * h.z)
        maxAhead = Math.max(maxAhead, dx * h.x + dz * h.z)
        minSide = Math.min(minSide, dz * h.x - dx * h.z)
        maxSide = Math.max(maxSide, dz * h.x - dx * h.z)
        minAbove = Math.min(minAbove, out.y - (cam.y + HELI.above))
        minClear = Math.min(minClear, out.y - (ground(out.x, out.z) + HELI.minClearance))
      }
    }
    expect(minAhead).toBeCloseTo(HELI.ahead, 6)
    expect(maxAhead).toBeCloseTo(HELI.ahead, 6)
    expect(maxSide).toBeLessThanOrEqual(HELI.side + 1e-9)
    expect(maxSide).toBeGreaterThan(HELI.side * 0.95)
    expect(minSide).toBeGreaterThanOrEqual(-HELI.side - 1e-9)
    expect(minAbove).toBeGreaterThanOrEqual(0)
    expect(minClear).toBeGreaterThanOrEqual(0)
    // Over high ground it climbs to keep its clearance.
    expect(anchorAt(out, cam, { x: 0, z: -1 }, 0, () => 500).y).toBe(500 + HELI.minClearance)
  })

  it('follows the camera down a descent so it stays in frame, never under its street clearance (#966)', () => {
    const out = new THREE.Vector3()
    const cam = new THREE.Vector3(0, 300, 0)
    const level = anchorAt(out, cam, { x: 0, z: -1 }, 0, () => 0).y
    // Looking down a 1-in-5 descent: the point it hovers over drops with the view centre 560 ahead.
    const down = anchorAt(out, cam, { x: 0, z: -1 }, 0, () => 0, lookSlope({ x: 0, y: -0.2, z: -1 })).y
    expect(level - down).toBeCloseTo(0.2 * HELI.ahead, 6)
    // A steep look is held to `maxLookSlope`, and the street floor still holds.
    expect(anchorAt(out, cam, { x: 0, z: -1 }, 0, () => 0, -5).y).toBe(Math.max(300 - HELI.maxLookSlope * HELI.ahead + HELI.above, HELI.minClearance))
    expect(anchorAt(out, new THREE.Vector3(0, 30, 0), { x: 0, z: -1 }, 0, () => 0, -0.4).y).toBe(HELI.minClearance)
  })

  it('rises with a look up a climb, `ahead` along the look, `above` the point it looks at (#1407)', () => {
    const out = new THREE.Vector3()
    const cam = new THREE.Vector3(0, 100, 0)
    const steep = Math.tan(70 * (Math.PI / 180))
    anchorAt(out, cam, { x: 0, z: -1 }, 0, () => 0, steep)
    const run = -out.z
    expect(Math.hypot(run, steep * run)).toBeCloseTo(HELI.ahead, 6)
    expect(out.y).toBeCloseTo(cam.y + steep * run + HELI.above, 6)
    // Looking straight up it is `ahead` over the camera, no further.
    expect(anchorAt(out, cam, { x: 0, z: -1 }, 0, () => 0, 1e9).y).toBeCloseTo(cam.y + HELI.ahead + HELI.above, 3)
  })

  it('lands the searchlight\'s spot on the street, `ahead` along the heading and `side` to its right', () => {
    const out = new THREE.Vector3()
    const spot = spotAt(out, new THREE.Vector3(10, 200, 20), { x: 0, z: -1 }, { ahead: 300, side: 50 }, () => 7)
    expect([spot.x, spot.y, spot.z]).toEqual([60, 8, -280])
  })
})

describe('the Helicopter climbs out (#1408)', () => {
  // Level 7's ride: the face-off to 46 s, the climb to 51, the rooftop circuit to 60 (`cityTrack.ts` BEATS)
  const level = shippedLevel('level7')
  const curve = createTrackCurve(level.track)
  const table = buildArcTable(curve)
  const profile = rideProfile(table, rideModel(level.track, table), 62)
  const tAt = (sec: number) => tAtDistance(table, profile[Math.round(sec * PROFILE_RATE)])
  const railY = (sec: number) => table.y[indexAtT(table, tAt(sec))]
  const EYE = 10
  const camAt = (out: THREE.Vector3, sec: number) => {
    const i = indexAtT(table, tAt(sec))
    return out.set(table.x[i], table.y[i] + EYE, table.z[i])
  }
  const tangent = (sec: number) => {
    const f = curve.getTangentAt(tAt(sec))
    const l = Math.hypot(f.x, f.z)
    return { x: f.x / l, z: f.z / l }
  }
  const bearing = (sec: number, dx: number, dz: number) => {
    const f = tangent(sec)
    return Math.abs(Math.atan2(dx * f.z - dz * f.x, dx * f.x + dz * f.z))
  }
  const turn: TurnCircle = { x: 0, z: 0, radius: 0, tx: 0, tz: 0 }
  const cam = new THREE.Vector3()
  const at = new THREE.Vector3()

  it('is the boss of a ride with a climb out of the canyon onto the roofs', () => {
    expect(level.boss?.type).toBe('helicopter')
    expect(railY(51) - railY(45)).toBeGreaterThan(250)
  })

  it("rises out of the canyon ahead of the car's climb and is over the top a second or more before the car", () => {
    const top = railY(51)
    // In the canyon through the face-off: no higher than the climb's foot puts it
    expect(climbFloor(table, tAt(43))).toBeLessThan(railY(43) + CLIMB_OUT.above + 40)
    const secs = Array.from({ length: 120 }, (_, i) => 42 + i * 0.1)
    const heliUp = secs.find((s) => climbFloor(table, tAt(s)) >= top + CLIMB_OUT.above - 10)!
    const carUp = secs.find((s) => railY(s) >= top - 10)!
    expect(heliUp).toBeDefined()
    expect(carUp).toBeDefined()
    expect(carUp - heliUp, 'seconds it is over the top before the car').toBeGreaterThanOrEqual(1)
    // It starts up only as the climb comes (46 s), not from the face-off's start (40 s)
    const heliOff = secs.find((s) => climbFloor(table, tAt(s)) >= railY(s) + CLIMB_OUT.above + 30)!
    expect(heliOff).toBeGreaterThan(43)
  })

  it("waits at the climb's foot with its hub in the middle of a level look, and still tops the climb before the car (#2259)", () => {
    // The middle 60% of the view's height (`AIM_CENTRAL`), for a camera of 80°
    const central = 0.6 * Math.tan((40 * Math.PI) / 180)
    const at = new THREE.Vector3()
    const height = (sec: number, slope: number) => {
      const t = tAt(sec)
      camAt(cam, sec)
      return climbOutHeight(anchorAt(at, cam, tangent(sec), 0, () => 0, slope).y, climbFloor(table, t))
    }
    const hub = HELICOPTER.weakPoints.find((w) => w.id === 'hub')!.offset[1]
    for (let s = 42; s <= 46.5; s += 0.5) {
      // Its bob at its highest
      const rise = height(s, 0) + hub + 16 - (railY(s) + EYE)
      expect(rise / HELI.ahead, `the hub's height in the view at ${s} s`).toBeLessThan(central)
    }
    const climbing = Math.tan((60 * Math.PI) / 180)
    expect(height(48.5, climbing), 'over the top with the car on the climb').toBeGreaterThan(railY(51))
  })

  it('circles the rooftop circuit with the car, round its middle at one distance, ahead in its view and about level with its eye', () => {
    const centre = { x: 0, z: 0 }
    const radii: number[] = []
    const secs = Array.from({ length: 70 }, (_, i) => 52 + i * 0.1)
    for (const s of secs) {
      turnCircle(turn, table, tAt(s))
      expect(orbitWeight(turn.radius), `orbiting fully at ${s.toFixed(1)} s`).toBe(1)
      centre.x += turn.x / secs.length
      centre.z += turn.z / secs.length
    }
    for (const s of secs) {
      turnCircle(turn, table, tAt(s))
      expect(Math.hypot(turn.x - centre.x, turn.z - centre.z), 'one turn centre round the circuit').toBeLessThan(40)
      orbitAt(at, camAt(cam, s), turn)
      radii.push(Math.hypot(at.x - centre.x, at.z - centre.z))
      expect(bearing(s, at.x - cam.x, at.z - cam.z), `its bearing off the rider's heading at ${s.toFixed(1)} s`).toBeLessThan(0.3)
      expect(Math.hypot(at.x - cam.x, at.z - cam.z)).toBeCloseTo(ROOF_ORBIT.ahead, 0)
      expect(at.y - cam.y).toBe(ROOF_ORBIT.above)
    }
    expect(Math.max(...radii) - Math.min(...radii), 'one orbit round the middle').toBeLessThan(60)
    // Outside the circuit's own rails, clear of the car's way round
    expect(Math.min(...radii)).toBeGreaterThan(turn.radius + 100)
  })

  it("unbeaten, swoops in on the roofs after three seconds, in the middle of an upright phone and clear of the circuit's rails (#3053)", () => {
    const [off, close] = ROOF_STATIONS
    const circuit = indexAtT(table, tAt(52))
    expect(roofStation(0)).toBe(off)
    expect(roofStation(close.from - 0.01)).toBe(off)
    expect(roofStation(close.from)).toBe(close)
    expect(roofStation(60)).toBe(close)
    expect(close.near).toBeLessThan(0.75 * off.near)
    const phoneHalfWidth = Math.tan((40 * Math.PI) / 180) * (390 / 844)
    for (let s = 52 + close.from; s < 60; s += 0.1) {
      turnCircle(turn, table, tAt(s))
      takeStation(orbitAt(at, camAt(cam, s), turn), cam, tangent(s), 0, close)
      const dx = at.x - cam.x, dz = at.z - cam.z
      expect(Math.tan(bearing(s, dx, dz)), `its middle in the frame at ${s.toFixed(1)} s`).toBeLessThan(0.4 * phoneHalfWidth)
      let gap = Infinity
      for (let i = circuit; i < table.x.length; i++) gap = Math.min(gap, Math.hypot(table.x[i] - at.x, table.y[i] - at.y, table.z[i] - at.z))
      expect(gap, `from the rails at ${s.toFixed(1)} s`).toBeGreaterThan(50)
    }
  })

  it("doesn't orbit down the face-off's straight or up the climb", () => {
    for (let s = 41; s <= 50; s += 0.5) expect(orbitWeight(turnCircle(turn, table, tAt(s)).radius), `at ${s} s`).toBe(0)
  })

  it('tips its rotor to a rider below, up to its limit, and not for one level with it', () => {
    expect(faceDown(0, 400)).toBe(0)
    expect(faceDown(-100, 400)).toBe(0)
    expect(faceDown(400, 400)).toBeCloseTo(Math.PI / 4)
    expect(faceDown(1000, 10)).toBe(FACE_DOWN.max)
  })

  it('falls on out ahead into the street in front of the rider, in the look, not under the car', () => {
    const defeat = 55
    orbitAt(at, camAt(cam, defeat), turnCircle(turn, table, tAt(defeat)))
    const from = at.y
    let landed = -1
    for (let k = 0; k <= 100; k++) {
      const s = k * 0.05
      camAt(cam, defeat + s)
      orbitAt(at, cam, turnCircle(turn, table, tAt(defeat + s)))
      const h = tangent(defeat + s)
      at.x += h.x * fallOut(s)
      at.z += h.z * fallOut(s)
      at.y = from - fallDrop(s)
      if (at.y <= 30) {
        landed = s
        break
      }
    }
    expect(landed, 'seconds to the crash').toBeGreaterThan(0)
    expect(landed).toBeLessThan(HELI_FALL.exitSeconds)
    const run = Math.hypot(at.x - cam.x, at.z - cam.z)
    expect(run).toBeGreaterThan(500)
    expect(Math.atan2(cam.y - at.y, run), 'below the look, inside the frame (half of 80°)').toBeLessThan(0.6)
    expect(bearing(defeat + landed, at.x - cam.x, at.z - cam.z)).toBeLessThan(0.4)
  })
})

