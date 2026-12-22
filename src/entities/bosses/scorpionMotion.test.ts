import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { createHeightFunction, createTerrainSurface, getTerrainMeshSize, sampleTrackPath } from '@/utils/terrainNoise'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { desertObstacles, layoutDesert } from '@/levels/environments/biomes/desert/desertLayout'
import { indexAhead, trackTangent } from '@/entities/spawning/spawnPlacement'
import { BOSS_SPECS, GIANT_SCORPION } from './bossSpecs'
import { applyHit, bossMaxScore, createBossState, exposedWeakPoints, isDefeated, type BossState } from './bossModel'
import { inWindow } from './bossCycle.hot'
import {
  LUNGE_IMPACT_S, PERCH, SCORPION_LUNGE, SEEN_PERCH, SCORPION_RISE, approachAngle, createTailPose, faceYaw, footStep, layTail,
  lungeAmount, lungeImpactBetween, FIRST_RISE, firstRiseHeld, SCORPION_BODY, STUB_STAND, standGround, stubStand, NARROW, standNarrow, type StrikePlant, plantStrike, plantedAt, PLANT_SIDE, perchBehind, perchClear, pickPerch, pickSeenPerch, riseOffset, scorpionShut, strikeClock, easeTurn, STRIKE_HOLD, leadLook, STRIKE_WINDOW, STUB_SLOT, type Perch, type TailPose, type PerchInput,
} from './scorpionMotion.hot'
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

  it('claws take 5 hits for 60, tail segments 1 for 40, the stinger 9 for the 400 reward (#1059, #1365)', () => {
    const wp = (id: string) => GIANT_SCORPION.weakPoints.find((w) => w.id === id)!
    expect([wp('claw-l').hp, wp('claw-l').score]).toEqual([5, 60])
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

  it('gets shorter as segments break, down to the stinger on the bare stub', () => {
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
  const groundFn = createTerrainSurface(
    createHeightFunction('desert', sampleTrackPath((t) => curve.getPointAt(t))),
    getTerrainMeshSize('desert'),
  )
  const index = buildTrackIndex(table)
  const avoid = desertObstacles(layoutDesert(groundFn, table).mesas)
  const riders = Array.from({ length: 80 }, (_, i) => indexAhead(table, 0, (i / 80) * table.length))
  const view = (at: number): PerchInput => {
    const t = trackTangent(table, at)
    const h = Math.hypot(t.x, t.z) || 1
    return { index, avoid, camera: { x: table.x[at], z: table.z[at] }, forwardX: t.x / h, forwardZ: t.z / h }
  }

  it('the bare stub tries the near slot closest to the look first (#1864)', () => {
    const nearest = Math.min(...PERCH.slots.map(([ahead]) => ahead))
    const bearing = ([ahead, side]: readonly [number, number]) => Math.atan2(side, ahead)
    const near = SEEN_PERCH.slots.filter(([ahead]) => ahead < nearest)
    expect(SEEN_PERCH.slots[STUB_SLOT][0]).toBeLessThan(nearest)
    expect(bearing(SEEN_PERCH.slots[STUB_SLOT])).toBe(Math.min(...near.map(bearing)))
  })

  it('SEEN_PERCH is PERCH with farther and nearer slots after it, so a normal fight keeps to its own sand', () => {
    expect(SEEN_PERCH.slots.slice(0, PERCH.slots.length)).toEqual(PERCH.slots)
    const farthest = Math.max(...PERCH.slots.map(([ahead]) => ahead))
    const nearest = Math.min(...PERCH.slots.map(([ahead]) => ahead))
    const extra = SEEN_PERCH.slots.slice(PERCH.slots.length)
    expect(extra.filter(([ahead]) => ahead > farthest).length).toBeGreaterThan(0)
    expect(extra.filter(([ahead]) => ahead < nearest).length).toBeGreaterThan(0)
    expect(extra.every(([ahead]) => ahead > farthest || ahead < nearest)).toBe(true)
  })

  it('pickSeenPerch takes only a slot the rider sees, and leaves the perch be when none is', () => {
    const at = riders[10]
    const perch: Perch = { x: 1, z: 2, slot: 0, sign: 1 }
    expect(pickSeenPerch(perch, { ...view(at), seen: () => false })).toBe(false)
    expect(perch).toEqual({ x: 1, z: 2, slot: 0, sign: 1 })
    const left = (x: number, z: number) => {
      const v = view(at)
      return (x - v.camera.x) * v.forwardZ - (z - v.camera.z) * v.forwardX > 0
    }
    expect(pickSeenPerch(perch, { ...view(at), seen: left })).toBe(true)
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

  it('leaves the perch untouched when nothing is clear', () => {
    const blocked: PerchInput = { ...view(riders[0]), index: { table, near: () => true } }
    const perch: Perch = { x: 1, z: 2, slot: 3, sign: -1 }
    expect(pickPerch(perch, blocked)).toBe(false)
    expect(perch).toEqual({ x: 1, z: 2, slot: 3, sign: -1 })
  })
})

describe('standNarrow (#2286)', () => {
  const open = (blocked: (x: number, z: number) => boolean = () => false): PerchInput => ({
    index: { near: (x: number, z: number) => blocked(x, z) } as unknown as PerchInput['index'],
    avoid: [], camera: { x: 0, z: 0 }, forwardX: 0, forwardZ: -1,
  })
  const stand = (): StrikePlant => ({ ahead: 0, side: 0, on: false })
  const perch = (): Perch => ({ x: 0, z: 0, slot: 0, sign: 1 })

  it('puts its open parts, not its body, on the look, and keeps them there as the look turns', () => {
    const s = stand()
    const p = perch()
    const input = open()
    expect(standNarrow(s, p, input, 200, 0, NARROW.far)).toBe(true)
    expect([p.x, p.z]).toEqual([-200, -NARROW.far])
    input.forwardX = 1
    input.forwardZ = 0
    standNarrow(s, p, input, 0, 200, NARROW.far)
    expect([p.x, p.z]).toEqual([NARROW.far, -200])
  })

  it('holds its spot through a small sway of its parts and steps over for a big one', () => {
    const s = stand()
    const p = perch()
    standNarrow(s, p, open(), 0, 0, NARROW.far)
    standNarrow(s, p, open(), NARROW.far * NARROW.off * 0.9, 0, NARROW.far)
    expect(s.side).toBeCloseTo(0)
    standNarrow(s, p, open(), 300, 0, NARROW.far)
    expect(s.side).toBeCloseTo(-300)
  })

  it('walks to the nearest clear, seen spot, and stays put when there is none', () => {
    const s = stand()
    const p = perch()
    standNarrow(s, p, open(), 0, 0, NARROW.far)
    expect(standNarrow(s, p, { ...open((_x, z) => z < -950), seen: (_x, z) => z < -650 }, 0, 0, NARROW.far)).toBe(true)
    expect([s.ahead, s.side]).toEqual([900, 0])
    expect(standNarrow(s, p, open(() => true), 0, 0, NARROW.far)).toBe(false)
    expect([s.ahead, p.z]).toEqual([900, -900])
  })
})

describe('perchBehind', () => {
  const input = { camera: { x: 10, z: 0 }, forwardX: 0, forwardZ: -1 } as PerchInput
  it('is true only for a perch the rider has passed', () => {
    expect(perchBehind({ x: 10, z: -500, slot: 9, sign: 1 }, input)).toBe(false)
    expect(perchBehind({ x: 400, z: 300, slot: 9, sign: 1 }, input)).toBe(true)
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

describe('plantStrike (#2176)', () => {
  it('holds a strike on the rider look, stepped in towards it, as the view turns and the rider rides on', () => {
    const plant = { ahead: 0, side: 0, on: false }
    // Rider at the origin looking down +z; it stands 900 ahead, 400 to the right (right of +z is −x).
    plantStrike(plant, 0, 0, 0, 1, -400, 900)
    expect(plant).toEqual({ ahead: 900, side: 400 * PLANT_SIDE, on: true })
    const at = { x: 0, z: 0 }
    // The rider rides on 300 and the view turns a quarter left (+x): the plant comes round with it.
    plantedAt(at, plant, 0, 300, 1, 0)
    expect(at.x).toBeCloseTo(900)
    expect(at.z).toBeCloseTo(300 + 400 * PLANT_SIDE)
    // Its bearing off the look is narrower than where the windup found it.
    expect(Math.atan2(plant.side, plant.ahead)).toBeLessThan(Math.atan2(400, 900))
  })
})

describe('firstRiseHeld and stubStand (#2176)', () => {
  it('holds the first burst while the view is pitched down the drop, never past maxS', () => {
    expect(firstRiseHeld(0.1, -0.7)).toBe(true)
    expect(firstRiseHeld(0.1, FIRST_RISE.slope + 0.05)).toBe(false)
    expect(firstRiseHeld(FIRST_RISE.maxS, -0.9)).toBe(false)
  })

  it('stands on its feet, the bare stub raised so its stinger clears the sand behind it, within rearMax', () => {
    const tailY = SCORPION_BODY.tailBase[0]
    const sand = (h: number) => (_x: number, z: number) => (z < 0 ? h : 100)
    expect(stubStand(100, sand(100), 0, 0, 0, 1)).toBe(100)
    expect(stubStand(100, sand(200), 0, 0, 0, 1) + tailY).toBe(200 + STUB_STAND.clear)
    expect(stubStand(100, sand(1000), 0, 0, 0, 1)).toBe(100 + STUB_STAND.rearMax)
    const feet = new Float32Array(2 * SCORPION_BODY.feet.length)
    const step = { dz: 0, lift: 0 }
    expect(standGround(feet, step, 0, sand(100), 0, 0, 0, 1, 100, false)).toBe(100)
    expect(feet.every((g) => g === 100)).toBe(true)
    expect(standGround(feet, step, 0, sand(200), 0, 0, 0, 1, 100, true) + tailY).toBeGreaterThanOrEqual(200 + STUB_STAND.clear)
  })
})
