import { JETTY, jettyScreens, layoutJetties } from '@/levels/environments/biomes/desert/city'
import { jettyHides } from '@/levels/environments/biomes/desert/city.hot'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { createHeightFunction, sampleTrackPath, sightClear } from '@/utils/terrainNoise'
import { drawnTerrain } from '@/utils/thinTerrain'
import { tAtLoopDistance } from '@/track/arcLength.hot'
import { BASE_VERTICAL_FOV, SPEED_FOV_DEG } from '@/track/cameraFov.hot'
import { LOOK_AHEAD_UNITS, lookAheadDirection } from '@/track/cameraRig.hot'
import { getTrackDimensions } from '@/track/trackDimensions'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { desertObstacles, layoutDesert } from '@/levels/environments/biomes/desert/desertLayout'
import { indexAhead, trackTangent } from '@/entities/spawning/riderView'
import { BOSS_SPECS, GIANT_SCORPION } from './bossSpecs'
import { applyHit, bossMaxScore, createBossState, exposedWeakPoints, isDefeated, type BossState } from './bossModel'
import { pointInFrame } from './bossAim.hot'
import { approachAngle, inWindow } from './bossCycle.hot'
import {
  LUNGE_IMPACT_S, PERCH, SCORPION_LUNGE, SCORPION_RISE, lungeAmount, lungeImpactBetween, FIRST_RISE, firstRiseHeld, SCORPION_BODY, STAND, standAt, standOnLook, pivotOnLook, roomAcross, ACROSS_YAW, openPartY, type RiderView, type Stand,
  carryWithLook, perchClear, pickPerch, pickSeenPerch, riseOffset, scorpionPartShut, tailGlow, VENOM_EBB_S, venomEbb, scorpionShut, strikeClock, easeTurn, STRIKE_HOLD, leadLook, STRIKE_WINDOW, type Perch, type PerchInput,
} from './scorpionMotion.hot'
import { createTailPose, faceYaw, footStep, layTail, standGround, type TailPose } from './scorpionGait.hot'
import { SCORPION_TAIL } from './bossBodies'

const tailTopY = (pose: TailPose) => pose.y[pose.count]

const hitAll = (state: BossState, ids: string[]) =>
  ids.reduce((s, id) => {
    let next = s
    for (let i = 0; i < 20; i++) next = applyHit(next, id)
    return next
  }, state)

describe('Giant Scorpion spec', () => {
  const ids = () => exposedWeakPoints(createBossState(GIANT_SCORPION)).map((w) => w.id)

  it('opens with both claws and the four tail segments; the stinger waits', () => {
    expect(ids()).toEqual(['claw-l', 'claw-r', 'tail-0', 'tail-1', 'tail-2', 'tail-3'])
    expect(BOSS_SPECS.giantScorpion).toBe(GIANT_SCORPION)
  })

  it('the stinger is a target only once the tail is bare and the claws are broken', () => {
    let s = createBossState(GIANT_SCORPION)
    s = hitAll(s, ['claw-l', 'claw-r', 'tail-0', 'tail-1', 'tail-2'])
    expect(exposedWeakPoints(s).map((w) => w.id)).toEqual(['tail-3'])
    expect(applyHit(s, 'stinger')).toBe(s)
    s = hitAll(s, ['tail-3'])
    expect(exposedWeakPoints(s).map((w) => w.id)).toEqual(['stinger'])
    s = hitAll(s, ['stinger'])
    expect(isDefeated(s)).toBe(true)
  })

  it('claws take 7 hits for 60, tail segments 1 for 40, the stinger 9 for the 400 reward (#1059, #1365, #2335, #2354)', () => {
    const wp = (id: string) => GIANT_SCORPION.weakPoints.find((w) => w.id === id)!
    expect([wp('claw-l').hp, wp('claw-l').score]).toEqual([7, 60])
    expect([wp('tail-2').hp, wp('tail-2').score]).toEqual([1, 40])
    expect([wp('stinger').hp, wp('stinger').score]).toEqual([9, 0])
    expect(bossMaxScore(GIANT_SCORPION)).toBe(2 * 60 + 4 * 40 + 400)
  })
})

describe('it fights back (#1059)', () => {
  const striking = SCORPION_LUNGE.first + LUNGE_IMPACT_S
  const between = SCORPION_LUNGE.first + SCORPION_LUNGE.period - 0.5

  it('the tail opens only while it strikes, the claws only between strikes, the stinger always', () => {
    expect(['claw-l', 'tail-0', 'stinger'].map((id) => scorpionShut(id, striking, true))).toEqual([true, false, false])
    expect(['claw-l', 'tail-0', 'stinger'].map((id) => scorpionShut(id, between, true))).toEqual([false, true, false])
  })

  it('never shuts what is left once the other group is broken', () => {
    expect(scorpionShut('claw-l', striking, false)).toBe(false)
    expect(scorpionShut('tail-0', between, false)).toBe(false)
  })

  it('opens on its claws before its first strike, and its strike window holds the whole lunge', () => {
    expect(scorpionShut('claw-r', 0, true)).toBe(false)
    expect(scorpionShut('tail-3', 0, true)).toBe(true)
    expect(lungeAmount(STRIKE_WINDOW.first + STRIKE_WINDOW.openS + 0.01)).toBe(0)
  })
})

describe('tail', () => {
  it('stands taller than the ride is high on average, the stinger hooked over', () => {
    const pose = layTail(createTailPose(), SCORPION_TAIL.segments, 0, 0)
    expect(tailTopY(pose)).toBeGreaterThan(450)
    expect(pose.theta[SCORPION_TAIL.segments]).toBeGreaterThan(pose.theta[SCORPION_TAIL.segments - 1])
  })

  it('gets shorter as segments break, down to the stinger alone', () => {
    const tops = [4, 3, 2, 1, 0].map((live) => tailTopY(layTail(createTailPose(), live, 0, 0)))
    for (let i = 1; i < tops.length; i++) expect(tops[i]).toBeLessThan(tops[i - 1])
    const bare = layTail(createTailPose(), 0, 0, 0)
    expect(bare.count).toBe(0)
    expect(tailTopY(bare)).toBe(bare.y[0])
  })

  it('lunges forward over the body at the strike and winds back before it', () => {
    const rest = layTail(createTailPose(), 4, 0, 0)
    const restTip = rest.z[4]
    const strike = layTail(createTailPose(), 4, 1, 0)
    expect(strike.z[4]).toBeGreaterThan(restTip + 100)
    const windup = layTail(createTailPose(), 4, SCORPION_TAIL.windup, 0)
    expect(windup.z[4]).toBeLessThan(restTip)
  })
})

describe('lunge', () => {
  const L = SCORPION_LUNGE

  it('waits, winds up, strikes to 1, holds and recovers', () => {
    expect(lungeAmount(L.first - 0.1)).toBe(0)
    expect(lungeAmount(L.first + L.windupS)).toBeCloseTo(SCORPION_TAIL.windup)
    expect(lungeAmount(L.first + LUNGE_IMPACT_S + 0.01)).toBe(1)
    expect(lungeAmount(L.first + LUNGE_IMPACT_S + L.holdS + L.recoverS + 0.01)).toBeCloseTo(0)
  })

  it('lands one strike per period, at the impact moment', () => {
    let strikes = 0
    let prev = 0
    for (let t = 1 / 60; t <= L.first + L.period * 3; t += 1 / 60) {
      if (lungeImpactBetween(prev, t)) {
        strikes++
        expect(lungeAmount(t)).toBeGreaterThan(0.9)
      }
      prev = t
    }
    expect(strikes).toBe(3)
    expect(lungeImpactBetween(5, 5)).toBe(false)
  })
})

describe('its tail by night (#2952)', () => {
  const wps = GIANT_SCORPION.weakPoints
  const striking = STRIKE_WINDOW.first + 0.1
  const open = (hp: number[], age: number, night: boolean) => wps.filter((w, i) => w.phase === 0 && hp[i] > 0 && !scorpionPartShut(wps, hp, i, age, night)).map((w) => w.id)
  const whole = wps.map((w) => w.hp)

  it('comes off from the tip down, one segment lit at a time', () => {
    const hp = [...whole]
    for (const id of ['tail-3', 'tail-2', 'tail-1', 'tail-0']) {
      expect(open(hp, striking, true)).toEqual([id])
      hp[wps.findIndex((w) => w.id === id)] = 0
    }
    expect(open(hp, striking, true)).toEqual(['claw-l', 'claw-r'])
  })

  it('has something open whenever the day does, and the day is as it was', () => {
    for (let age = 0; age < 12; age += 0.05) {
      expect(open(whole, age, true).length > 0).toBe(open(whole, age, false).length > 0)
      expect(open(whole, age, false).length).toBe(inWindow(STRIKE_WINDOW, age) ? SCORPION_TAIL.segments : 2)
    }
  })

  it('stays lit at the tip once its claws are broken', () => {
    const hp = whole.map((n, i) => (wps[i].id.startsWith('claw') ? 0 : n))
    for (let age = 0; age < 8; age += 0.1) expect(open(hp, age, true)).toEqual(['tail-3'])
  })

  it('counts its tail broken only once every segment is, whatever its claws have left (#3154)', () => {
    const left = (broken: (id: string) => boolean) => wps.map((w) => (broken(w.id) ? 0 : 1))
    expect(tailGlow(wps, left((id) => id.startsWith('tail')))).toBe(1)
    expect(tailGlow(wps, left((id) => id.startsWith('tail') && id !== 'tail-0')), 'half on its last segment').toBe(0.5)
    expect(tailGlow(wps, left((id) => id === 'tail-3'))).toBe(0)
    expect(tailGlow(wps, left((id) => id.startsWith('claw')))).toBe(0)
  })

  it("the broken tail's light comes up whole, ebbs away and swells back, never as a flash (#3300)", () => {
    expect(venomEbb(0)).toBe(1)
    expect(venomEbb(VENOM_EBB_S / 2)).toBeCloseTo(0)
    expect(venomEbb(VENOM_EBB_S)).toBeCloseTo(1)
    for (let t = 0; t < VENOM_EBB_S; t += 0.1) expect(Math.abs(venomEbb(t + 0.1) - venomEbb(t))).toBeLessThan(0.05)
  })
})

describe('strikeClock (#1749)', () => {
  const dt = 1 / 60
  const windups = (seconds: number, aimed: (t: number) => boolean) => {
    const starts: number[] = []
    let clock = 0
    let held = 0
    for (let t = dt; t <= seconds; t += dt) {
      const next = strikeClock(clock, dt, aimed(t), held)
      held = next === clock ? held + dt : 0
      if (!inWindow(STRIKE_WINDOW, clock) && inWindow(STRIKE_WINDOW, next)) starts.push(t)
      clock = next
    }
    return starts
  }

  it('keeps the plain period while the tail is in the middle of the view', () => {
    const starts = windups(14, () => true)
    expect(starts.length).toBe(3)
    starts.forEach((t, i) => expect(t).toBeCloseTo(STRIKE_WINDOW.first + i * STRIKE_WINDOW.period, 1))
  })

  it('holds the windup until the tail comes into the middle of the view', () => {
    const [first] = windups(6, (t) => t > STRIKE_WINDOW.first + 0.8)
    expect(first).toBeCloseTo(STRIKE_WINDOW.first + 0.8, 1)
  })

  it('strikes anyway after the longest hold', () => {
    const [first] = windups(8, () => false)
    expect(first).toBeCloseTo(STRIKE_WINDOW.first + STRIKE_HOLD.maxS, 1)
  })

  it('eases the turn rate of the view over a few frames', () => {
    let turn = 0
    for (let i = 0; i < 60; i++) turn = easeTurn(turn, 0.5 * i * dt, 0.5 * (i + 1) * dt, dt)
    expect(turn).toBeCloseTo(0.5, 2)
    expect(easeTurn(0, Math.PI - 0.01, -Math.PI + 0.01, dt)).toBeLessThan(0.02 / dt)
    expect(easeTurn(0.3, 0, 1, 0)).toBe(0.3)
  })

  it('never holds a strike that has begun', () => {
    expect(strikeClock(STRIKE_WINDOW.first + 0.1, dt, false, 0)).toBeCloseTo(STRIKE_WINDOW.first + 0.1 + dt)
  })
})

describe('rise and collapse', () => {
  it('starts under the sand, bursts out past the surface and settles on it', () => {
    expect(riseOffset(0, -1)).toBeCloseTo(-SCORPION_RISE.depth)
    let peak = -Infinity
    for (let t = 0; t <= SCORPION_RISE.riseS; t += 0.01) peak = Math.max(peak, riseOffset(t, -1))
    expect(peak).toBeGreaterThan(0)
    expect(riseOffset(SCORPION_RISE.riseS + 1, -1)).toBeCloseTo(0)
  })

  it('collapses fully under the sand over sinkS once defeated', () => {
    const up = SCORPION_RISE.riseS + 5
    expect(riseOffset(up, 0)).toBeCloseTo(0)
    expect(riseOffset(up + SCORPION_RISE.sinkS, SCORPION_RISE.sinkS)).toBeCloseTo(-SCORPION_RISE.depth)
  })
})

describe('gait and facing', () => {
  it('alternates: neighbouring legs and opposite legs are half a cycle apart; stance feet stay down', () => {
    const a = footStep({ dz: 0, lift: 0 }, 1, 0, 1)
    const b = footStep({ dz: 0, lift: 0 }, 1, 1, 1)
    const c = footStep({ dz: 0, lift: 0 }, 1, 0, -1)
    expect(a.dz).toBeCloseTo(-b.dz)
    expect(a.dz).toBeCloseTo(-c.dz)
    expect(a.lift > 0).not.toBe(b.lift > 0)
    expect(Math.min(a.lift, b.lift)).toBe(0)
  })

  it('turns part of the way from the rider to its heading, the short way round', () => {
    expect(faceYaw(0, 1, 0.35)).toBeCloseTo(0.35)
    expect(faceYaw(3, -3, 0.5)).toBeCloseTo(3 + (2 * Math.PI - 6) / 2)
    expect(approachAngle(3, -3, 1)).toBeCloseTo(3 + 2 * Math.PI - 6)
  })
})

describe('perch (level 2)', () => {
  const curve = createTrackCurve(shippedLevel('level2').track)
  const table = buildArcTable(curve)
  const trackSamples = sampleTrackPath((t) => curve.getPointAt(t))
  const groundFn = drawnTerrain('desert', createHeightFunction('desert', trackSamples), trackSamples).surface
  const index = buildTrackIndex(table)
  const avoid = desertObstacles(layoutDesert(groundFn, table).mesas)
  const riders = Array.from({ length: 80 }, (_, i) => indexAhead(table, 0, (i / 80) * table.length))
  const view = (at: number): PerchInput => {
    const t = trackTangent(table, at)
    const h = Math.hypot(t.x, t.z) || 1
    return { index, avoid, camera: { x: table.x[at], z: table.z[at] }, forwardX: t.x / h, forwardZ: t.z / h }
  }

  it('pickSeenPerch takes only a slot the rider sees, and leaves the perch be when none is', () => {
    const at = riders[10]
    const perch: Perch = { x: 1, z: 2, slot: 0, sign: 1 }
    expect(pickSeenPerch(perch, { ...view(at), seen: () => false }, PERCH)).toBe(false)
    expect(perch).toEqual({ x: 1, z: 2, slot: 0, sign: 1 })
    const left = (x: number, z: number) => {
      const v = view(at)
      return (x - v.camera.x) * v.forwardZ - (z - v.camera.z) * v.forwardX > 0
    }
    expect(pickSeenPerch(perch, { ...view(at), seen: left }, PERCH)).toBe(true)
    expect(left(perch.x, perch.z)).toBe(true)
  })

  it('finds a spot ahead of the rider, clear of the rails, towers, landmarks and mesas, almost everywhere on the ride', () => {
    let found = 0
    const misses: number[] = []
    for (const [i, at] of riders.entries()) {
      const input = view(at)
      const perch: Perch = { x: 0, z: 0, slot: 0, sign: 1 }
      if (!pickPerch(perch, input)) {
        misses.push(i / riders.length)
        continue
      }
      found++
      expect(perchClear(input, perch.x, perch.z)).toBe(true)
      expect(index.near(perch.x, perch.z, PERCH.footprint)).toBe(false)
      for (const a of avoid) expect(Math.hypot(a.x - perch.x, a.z - perch.z)).toBeGreaterThan(a.r)
      const dx = perch.x - input.camera.x
      const dz = perch.z - input.camera.z
      expect(dx * input.forwardX + dz * input.forwardZ).toBeGreaterThan(500)
    }
    // The misses are the first drop, facing the Pyramid it dives into (#864), long before the boss: none in its turn home.
    expect(found / riders.length).toBeGreaterThanOrEqual(0.9)
    expect(misses.filter((share) => share > 0.8)).toEqual([])
  })

  it('keeps its slot and side while they stay clear', () => {
    let kept = 0
    let tries = 0
    for (const at of riders) {
      const perch: Perch = { x: 0, z: 0, slot: 0, sign: 1 }
      if (!pickPerch(perch, view(at))) continue
      const again = { ...perch }
      const next = view(indexAhead(table, at, 20))
      const before = { slot: again.slot, sign: again.sign }
      if (!pickPerch(again, next)) continue
      tries++
      if (again.slot === before.slot && again.sign === before.sign) kept++
    }
    expect(kept / tries).toBeGreaterThan(0.8)
  })

  it('prefers a slot the rider can see, and falls back to a hidden clear one when none is seen', () => {
    const clear: PerchInput = { ...view(riders[0]), index: { table, near: () => false }, avoid: [] }
    const seenSlot = 4
    const target: Perch = { x: 0, z: 0, slot: seenSlot, sign: -1 }
    expect(pickPerch(target, clear)).toBe(true)
    const picked: Perch = { x: 0, z: 0, slot: 0, sign: 1 }
    expect(pickPerch(picked, { ...clear, seen: (x, z) => x === target.x && z === target.z })).toBe(true)
    expect([picked.slot, picked.sign]).toEqual([seenSlot, -1])
    const hidden: Perch = { x: 0, z: 0, slot: 2, sign: 1 }
    expect(pickPerch(hidden, { ...clear, seen: () => false })).toBe(true)
    expect([hidden.slot, hidden.sign]).toEqual([2, 1])
  })

  it('keeps up with the look through the turns of its fight, inside the middle 60% of either view (#2354)', () => {
    const track = shippedLevel('level2').track
    const profile = rideProfile(table, rideModel(track, table), 70)
    const at = (s: number) => profile[Math.round((s * (profile.length - 1)) / 70)]
    const arrives = shippedLevel('level2').boss!.at
    for (const [shape, halfWidth] of [[STAND.wide, 1.4], [STAND.narrow, 0.55]] as const) {
      const stand: Stand = { ahead: 0, side: 0, on: false, backS: 0 }
      const body = { x: NaN, z: NaN }
      const off: number[] = []
      for (let s = arrives; s < 45; s += 0.1) {
        const input = view(indexAhead(table, 0, at(s)))
        const rider = curve.getPointAt(Math.min(1, at(s) / table.length))
        const seen = (x: number, z: number) => sightClear(groundFn, rider.x, rider.y + 60, rider.z, x, groundFn(x, z) + 80, z, 32, 10)
        const perch: Perch = { x: 0, z: 0, slot: 0, sign: 1 }
        if (!standOnLook(stand, perch, { ...input, seen }, 0, 0, shape)) {
          off.push(Infinity)
          continue
        }
        const k = Number.isNaN(body.x) ? 1 : 1 - Math.exp(-0.1 / STAND.followTau)
        body.x = k === 1 ? perch.x : body.x + (perch.x - body.x) * k
        body.z = k === 1 ? perch.z : body.z + (perch.z - body.z) * k
        const dx = body.x - input.camera.x
        const dz = body.z - input.camera.z
        const ahead = dx * input.forwardX + dz * input.forwardZ
        off.push(Math.abs(dz * input.forwardX - dx * input.forwardZ) / ahead / halfWidth)
      }
      expect(off.filter((o) => o <= 0.6).length / off.length).toBeGreaterThan(0.9)
    }
  })

  it('keeps its distance in a wide view through the turns of its fight, its open parts in the frame (#2371)', () => {
    const track = shippedLevel('level2').track
    const { eyeHeight, trackScale } = getTrackDimensions(track)
    const profile = rideProfile(table, rideModel(track, table), 70)
    const arrives = shippedLevel('level2').boss!.at
    const railAt = (s: number) => curve.getPointAt(tAtLoopDistance(table, s)).clone()
    const pose = createTailPose()
    let share = 0
    const open = { x: 0, z: 0 }
    const jetties = jettyScreens(layoutJetties(table))
    for (const fov of [BASE_VERTICAL_FOV, BASE_VERTICAL_FOV + SPEED_FOV_DEG]) {
      const camera = new THREE.PerspectiveCamera(fov, 16 / 9, 1, 1e5)
      const seesPoint = (x: number, up: number, z: number, ndc: number) => pointInFrame(camera, camera.position, groundFn, x, groundFn(x, z) + up, z, ndc)
      const input: PerchInput = {
        index, avoid, camera: camera.position, forwardX: 0, forwardZ: -1,
        seen: (x, z, whole) => {
          const y = openPartY(groundFn(x, z), groundFn(x - open.x, z - open.z))
          return pointInFrame(camera, camera.position, groundFn, x, y, z, 0.75)
            && !(share >= STAND.jettiesFrom && jettyHides(jetties, JETTY, camera.position, { x, y, z }, STAND.jettyMargin)) && (!whole || seesPoint(x, 480, z, 0.75))
        },
      }
      const stand: Stand = { ahead: 0, side: 0, on: false, backS: 0 }
      const perch: Perch = { x: 0, z: 0, slot: 0, sign: 1 }
      const body = { x: 0, z: 0, yaw: 0 }
      const steps: string[] = []
      const frames = (45 - arrives) * 60
      let inView = 0
      let crowded = 0
      for (let f = 0; f < frames; f++) {
        const age = f / 60
        const k = Math.floor((arrives + age) * 10)
        const s = profile[k] + (profile[k + 1] - profile[k]) * ((arrives + age) * 10 - k)
        share = s / table.length
        const eye = railAt(s)
        const look = lookAheadDirection(curve.getTangentAt(tAtLoopDistance(table, s)).clone(), railAt(s + LOOK_AHEAD_UNITS * trackScale).sub(eye).normalize(), new THREE.Vector3())
        camera.position.copy(eye).y += eyeHeight
        camera.lookAt(look.x + camera.position.x, look.y + camera.position.y, look.z + camera.position.z)
        camera.updateMatrixWorld()
        input.forwardX = look.x / Math.hypot(look.x, look.z)
        input.forwardZ = look.z / Math.hypot(look.x, look.z)

        layTail(pose, SCORPION_TAIL.segments, lungeAmount(age), 0)
        const striking = inWindow(STRIKE_WINDOW, age)
        const openZ = striking ? pose.z.slice(0, pose.count).reduce((a, b) => a + b) / pose.count : SCORPION_BODY.claw[2]
        const was = stand.on ? stand.ahead : 0
        const reach = f > 0 ? openZ : 0
        open.x = Math.sin(body.yaw) * reach
        open.z = Math.cos(body.yaw) * reach
        if (!standOnLook(stand, perch, input, open.x, open.z, STAND.wide, 1 / 60)) stand.on = false
        if (was && Math.abs(stand.ahead - was) >= 200) steps.push(`${(arrives + age).toFixed(2)} s: ${was} > ${stand.ahead}`)
        const follow = f > 0 ? 1 - Math.exp(-1 / 60 / STAND.followTau) : 1
        body.x += (perch.x - body.x) * follow
        body.z += (perch.z - body.z) * follow
        const toRider = Math.atan2(camera.position.x - body.x, camera.position.z - body.z)
        body.yaw = approachAngle(body.yaw, faceYaw(toRider, Math.atan2(input.forwardX, input.forwardZ), 0.35), f > 0 ? 1 - Math.exp(-1 / 60 / 0.6) : 1)
        const partSeen = (z: number, up: number) => seesPoint(body.x + Math.sin(body.yaw) * z, up, body.z + Math.cos(body.yaw) * z, 0.9)
        if (striking ? [0, 1, 2, 3].some((i) => partSeen(pose.z[i], pose.y[i])) : partSeen(openZ, SCORPION_BODY.claw[1])) inView++
        if (Math.hypot(body.x - camera.position.x, body.z - camera.position.z) < 550) crowded++
      }
      expect(steps.length, steps.join(', ')).toBeLessThanOrEqual(2)
      expect(inView / frames).toBeGreaterThan(0.95)
      expect(crowded / 60).toBeLessThan(1.6)
    }
  })

  it('leaves the perch untouched when nothing is clear', () => {
    const blocked: PerchInput = { ...view(riders[0]), index: { table, near: () => true } }
    const perch: Perch = { x: 1, z: 2, slot: 3, sign: -1 }
    expect(pickPerch(perch, blocked)).toBe(false)
    expect(perch).toEqual({ x: 1, z: 2, slot: 3, sign: -1 })
  })
})

describe('standOnLook (#2286, #2354)', () => {
  const open = (blocked: (x: number, z: number) => boolean = () => false): PerchInput => ({
    index: { near: (x: number, z: number) => blocked(x, z) } as unknown as PerchInput['index'],
    avoid: [], camera: { x: 0, z: 0 }, forwardX: 0, forwardZ: -1,
  })
  const stand = (): Stand => ({ ahead: 0, side: 0, on: false, backS: 0 })
  const perch = (): Perch => ({ x: 0, z: 0, slot: 0, sign: 1 })

  it('puts its open parts, not its body, on the look, and keeps them there as the look turns', () => {
    const s = stand()
    const p = perch()
    const input = open()
    expect(standOnLook(s, p, input, 200, 0, STAND.narrow)).toBe(true)
    expect([p.x, p.z]).toEqual([-200, -STAND.narrow.far])
    input.forwardX = 1
    input.forwardZ = 0
    standOnLook(s, p, input, 0, 200, STAND.narrow)
    expect([p.x, p.z]).toEqual([STAND.narrow.far, -200])
  })

  it('turns across the look when the rails leave room for that side only, its parts staying mid-look (#3032)', () => {
    // Rails from 200 left of the look rightwards; its last claw reaches 450 to its left.
    const input = open((x) => x > -200)
    const s = stand()
    const p = perch()
    expect(standOnLook(s, p, input, -450, 0, STAND.narrow)).toBe(false)
    expect(roomAcross(s, input, -450, 0, STAND.narrow)).toBe(1)
    expect(roomAcross(s, open(() => true), -450, 0, STAND.narrow)).toBe(0)
    s.ahead = 900
    pivotOnLook(s, p, input, -450, 0)
    expect([p.x, p.z]).toEqual([450, -900])
    // Turned: its claw's reach to the right of the look, for a body facing ACROSS_YAW off it.
    const reach = SCORPION_BODY.claw[2] * Math.sin(ACROSS_YAW)
    expect(standOnLook(s, p, input, reach, 0, STAND.narrow)).toBe(true)
    expect(Math.abs(p.x + reach)).toBeLessThanOrEqual(3 * STAND.narrow.side * s.ahead)
  })

  it('holds its spot through a small sway of its parts and steps over for a big one', () => {
    const s = stand()
    const p = perch()
    standOnLook(s, p, open(), 0, 0, STAND.narrow)
    standOnLook(s, p, open(), STAND.narrow.far * STAND.narrow.off * 0.9, 0, STAND.narrow)
    expect(s.side).toBeCloseTo(0)
    standOnLook(s, p, open(), 300, 0, STAND.narrow)
    expect(s.side).toBeCloseTo(-300)
  })

  it('bursts out where it shows whole, then holds that spot while its claws are seen (#2371)', () => {
    const s = stand()
    const p = perch()
    const wholeFrom = (far: number) => ({ ...open(), seen: (_x: number, z: number, whole?: boolean) => !whole || z <= -far })
    expect(standOnLook(s, p, wholeFrom(1100), 0, 0, STAND.wide)).toBe(true)
    expect(s.ahead).toBe(1100)
    standOnLook(s, p, wholeFrom(1300), 0, 0, STAND.wide)
    expect(s.ahead).toBe(1100)
    s.on = false
    expect(standOnLook(s, p, wholeFrom(Infinity), 0, 0, STAND.wide)).toBe(true)
    expect(s.ahead).toBe(STAND.wide.far)
  })

  it('backs off from the near sand once a spot farther off stays clear (#2371)', () => {
    const s = stand()
    const p = perch()
    const seenFrom = (from: number, to: number) => ({ ...open(), seen: (_x: number, z: number) => z <= -from && z >= -to })
    const step = (input: PerchInput) => standOnLook(s, p, input, 0, 0, STAND.wide, 0.1)
    step(seenFrom(400, 600))
    expect(s.ahead).toBe(600)
    step(seenFrom(400, 1300))
    expect(s.ahead).toBe(600)
    step(seenFrom(400, 600))
    step(seenFrom(400, 1300))
    expect(s.ahead).toBe(600)
    step(seenFrom(400, 1300))
    expect(s.ahead).toBe(STAND.wide.far)
  })

  it('moves on an upright phone to where every open part shows, once that has lasted, and stays where some do if none is (#3208)', () => {
    const s = stand()
    const p = perch()
    const everyFrom = (z: number) => ({ ...open(), seen: (_x: number, at: number, whole?: boolean) => !whole || at <= -z })
    standOnLook(s, p, everyFrom(STAND.narrow.far), 0, 0, STAND.narrow)
    expect(s.ahead).toBe(STAND.narrow.far)
    for (let t = 0; t < 1; t += 0.1) standOnLook(s, p, everyFrom(Infinity), 0, 0, STAND.narrow, 0.1)
    expect(s.ahead).toBe(STAND.narrow.far)
    standOnLook(s, p, everyFrom(900), 0, 0, STAND.narrow, 0.1)
    expect(s.ahead).toBe(STAND.narrow.far)
    standOnLook(s, p, everyFrom(900), 0, 0, STAND.narrow, 0.1)
    expect(s.ahead).toBe(900)
  })

  it('walks to the nearest clear, seen spot, and stays put when there is none', () => {
    const s = stand()
    const p = perch()
    standOnLook(s, p, open(), 0, 0, STAND.narrow)
    expect(standOnLook(s, p, { ...open((_x, z) => z > -750), seen: (_x, z) => z < -650 }, 0, 0, STAND.narrow)).toBe(true)
    expect([s.ahead, s.side]).toEqual([800, 0])
    expect(standOnLook(s, p, open(() => true), 0, 0, STAND.narrow)).toBe(false)
    expect([s.ahead, p.z]).toEqual([800, -800])
  })
})

describe('openPartY (#2973)', () => {
  it('is over the sand under the claws on the flat, and keeps the level of the body where the dune climbs ahead of it', () => {
    expect(openPartY(100, 100)).toBe(180)
    expect(openPartY(200, 100)).toBe(100 + SCORPION_BODY.claw[1])
    expect(openPartY(100, 200)).toBe(180)
  })
})

describe('carryWithLook (#2910)', () => {
  it('keeps a point where it is in the picture as the rider moves and turns, only when carried', () => {
    const was: RiderView = { x: 0, z: 0, lookX: 0, lookZ: -1 }
    const at = { x: 0, z: 0 }
    standAt(at, { ahead: 900, side: 120 }, was.x, was.z, was.lookX, was.lookZ)
    carryWithLook(at, was, 50, -80, Math.sin(0.4), -Math.cos(0.4), true)
    const want = { x: 0, z: 0 }
    standAt(want, { ahead: 900, side: 120 }, 50, -80, Math.sin(0.4), -Math.cos(0.4))
    expect(at.x).toBeCloseTo(want.x)
    expect(at.z).toBeCloseTo(want.z)
    carryWithLook(at, was, 0, 0, 0, -1, false)
    expect(at.x).toBeCloseTo(want.x)
    expect(was).toEqual({ x: 0, z: 0, lookX: 0, lookZ: -1 })
  })
})

describe('leadLook', () => {
  // Looking −z, its right is +x.
  const out = { x: 0, z: 0, sign: 1 as 1 | -1 }
  it('turns the look on towards the turn, by half its lag, and says which side', () => {
    const a = 0.3
    leadLook(out, 0, -1, Math.sin(a), -Math.cos(a), -1)
    expect(out.sign).toBe(1)
    expect(Math.atan2(out.x, -out.z)).toBeCloseTo(a * 1.5)
    leadLook(out, 0, -1, -Math.sin(a), -Math.cos(a), 1)
    expect(out.sign).toBe(-1)
    expect(Math.atan2(out.x, -out.z)).toBeCloseTo(-a * 1.5)
  })
  it('keeps the side and the look while it runs straight, and leads at most 0.6 rad', () => {
    leadLook(out, 0, -1, 0.005, -1, -1)
    expect(out.sign).toBe(-1)
    leadLook(out, 0, -1, 1, 0, 1)
    expect(Math.atan2(out.x, -out.z)).toBeCloseTo(Math.PI / 2 + 0.6)
  })
})

describe('firstRiseHeld and standGround (#2176)', () => {
  it('holds the first burst while the view is pitched down the drop, never past maxS', () => {
    expect(firstRiseHeld(0.1, -0.7)).toBe(true)
    expect(firstRiseHeld(0.1, FIRST_RISE.slope + 0.05)).toBe(false)
    expect(firstRiseHeld(FIRST_RISE.maxS, -0.9)).toBe(false)
  })

  it('stands on its feet', () => {
    const sand = (h: number) => () => h
    const feet = new Float32Array(2 * SCORPION_BODY.feet.length)
    const step = { dz: 0, lift: 0 }
    expect(standGround(feet, step, 0, sand(100), 0, 0, 0, 1, 100)).toBe(100)
    expect(feet.every((g) => g === 100)).toBe(true)
  })
})
