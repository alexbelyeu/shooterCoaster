import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { indexAtT } from '@/track/arcLength.hot'
import { withDragUnder } from '@/track/setPieces'
import { WATER_Y } from '@/entities/spawning/enemyPlacement'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { createHeightFunction, createTerrainSurface, getTerrainMeshSize, sampleTrackPath } from '@/utils/terrainNoise'
import { BASE_VERTICAL_FOV, fovForAspect, horizontalFov } from '@/track/cameraFov.hot'
import { BOSS_KILL_HOLD_SECONDS } from '@/levels/bossWin'
import { createRng } from '@/utils/rng'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { oceanLayout, seaObstacles } from '@/levels/environments/biomes/ocean/seaPlacement'
import { indexAhead, trackTangent } from '@/entities/spawning/riderView'
import { KRAKEN, BOSS_SPECS } from './bossSpecs'
import { createBossState, applyHit, exposedWeakPoints } from './bossModel'
import { BEATEN, FALL, GRIP, KRAKEN_NIGHT, NARROW, PAD_LOW, RAM, SLAM_IMPACT_S, SPOTS, SURFACE, UNDER, createChain, dragSpan, type Spot, type Striker } from './krakenMotion'
import { KRAKEN_HEAD, KRAKEN_TENTACLE } from './bossBodies'
import {
  armLit, armsLetGo, beatenTilt, dragAlong, eyeShut, eyeShutUnder, fallAlong, goesUnder, gripFrame, headFrame, headUnder, layChain, lightNextArm, limpArm, nightSlamLands, padDrop, padShut, pickSpot, ramFrame, ramHitBetween, riderDry, sideShare, slamBend, slamImpactBetween, surfacing, tippedEye, turnToward,
  tentacleFrame, UNDER_EYE,
} from './krakenMotion.hot'

const T = KRAKEN_TENTACLE
const LENGTH = T.segments * T.segLen
const viewHalfAt = (aspect: number) => Math.tan((horizontalFov(fovForAspect(BASE_VERTICAL_FOV, aspect), aspect) * Math.PI) / 360)
const DESKTOP = Infinity
const PHONE = viewHalfAt(390 / 844)
const frame = () => ({ emerge: 0, bend: 0, yaw: 0 })

describe('tentacle cycle', () => {
  const sinkAt = T.riseS + T.upS

  it('is under water before it starts, out after the rise, and under again once it has sunk', () => {
    expect(tentacleFrame(frame(), -0.5, sinkAt, 0).emerge).toBe(0)
    expect(tentacleFrame(frame(), 0, sinkAt, 0).emerge).toBeCloseTo(0)
    expect(tentacleFrame(frame(), T.riseS, sinkAt, 0).emerge).toBeCloseTo(1)
    expect(tentacleFrame(frame(), sinkAt - 0.1, sinkAt, 0).emerge).toBeCloseTo(1)
    expect(tentacleFrame(frame(), sinkAt + T.sinkS, sinkAt, 0).emerge).toBeCloseTo(0)
  })

  it('erupts: overshoots the surface a little during the rise', () => {
    let peak = 0
    for (let t = 0; t <= T.riseS; t += 0.01) peak = Math.max(peak, tentacleFrame(frame(), t, sinkAt, 0).emerge)
    expect(peak).toBeGreaterThan(1)
    expect(peak).toBeLessThan(1.3)
  })

  it('winds back, then slams over onto the water and recovers', () => {
    expect(slamBend(T.windupS * 0.99)).toBeLessThan(-0.4)
    expect(slamBend(SLAM_IMPACT_S)).toBeCloseTo(T.slam)
    expect(slamBend(SLAM_IMPACT_S + T.holdS + T.recoverS + 0.01)).toBe(0)
    const atImpact = tentacleFrame(frame(), T.slams[0] + SLAM_IMPACT_S, sinkAt, 0).bend
    expect(atImpact).toBeGreaterThan(T.slam - T.sway - 0.1)
  })

  it('reports each slam impact once, and none for a slam after it started sinking', () => {
    const at = T.slams[0] + SLAM_IMPACT_S
    expect(slamImpactBetween(at - 0.02, at, sinkAt, 0)).toBe(true)
    expect(slamImpactBetween(at, at + 0.02, sinkAt, 0)).toBe(false)
    expect(slamImpactBetween(at - 0.02, at, T.slams[0], 0)).toBe(false)
    expect(slamImpactBetween(at - 0.02, at, sinkAt, 1)).toBe(false)
    expect(slamImpactBetween(at + T.slamSpread - 0.02, at + T.slamSpread, sinkAt, 1)).toBe(true)
    for (let seed = 0; seed < T.count; seed++) {
      let impacts = 0
      for (let t = 0; t < sinkAt + T.sinkS; t += 1 / 60) if (slamImpactBetween(t, t + 1 / 60, sinkAt, seed)) impacts++
      expect(impacts, `tentacle ${seed}`).toBe(T.slams.length)
    }
  })

  it('shuts the pad from each wind-up until the slam lifts off the water, and only for slams before it sinks (#1059)', () => {
    const start = T.slams[0] + T.slamSpread
    expect(padShut(start - 0.01, sinkAt, 1)).toBe(false)
    expect(padShut(start, sinkAt, 1)).toBe(true)
    expect(padShut(start + SLAM_IMPACT_S + T.holdS - 0.01, sinkAt, 1)).toBe(true)
    expect(padShut(start + SLAM_IMPACT_S + T.holdS, sinkAt, 1)).toBe(false)
    expect(padShut(start, start, 1)).toBe(false)
    // Open more than half of the time it is up.
    let shut = 0
    let samples = 0
    for (let t = T.riseS; t < sinkAt; t += 0.05, samples++) if (padShut(t, sinkAt, 0)) shut++
    expect(shut / samples).toBeLessThan(0.5)
  })

  it('a slam brings the tip down to the water, beside the base', () => {
    const chain = layChain(createChain(), 1, T.slam)
    const tipY = chain.y[T.segments]
    const top = Math.max(...chain.y)
    expect(tipY).toBeLessThan(20)
    expect(top).toBeGreaterThan(LENGTH * 0.25)
    expect(chain.u[T.segments]).toBeGreaterThan(LENGTH * 0.4)
  })

  it('stands out of the water with its tip hooked back towards the rider, and is wholly under it when down', () => {
    const up = layChain(createChain(), 1, 0)
    expect(up.u[T.segments]).toBeLessThan(-20)
    expect(up.y[T.segments]).toBeGreaterThan(LENGTH * 0.8)
    const down = layChain(createChain(), 0, 0.3)
    expect(Math.max(...down.y)).toBeLessThan(1)
  })
})

describe('his lights by night (#2948)', () => {
  const LIT_S = KRAKEN_NIGHT.chargeS + T.strikeS
  const upUntil = T.riseS + T.upS
  /** A fight of his arms, `hitEvery` s a hit on the pad lit longest (never when 0): seconds with nothing lit, most lit at once, slams. */
  function fight(hitEvery: number) {
    const hp = Array.from({ length: T.count }, () => 4)
    const arms: Striker[] = hp.map((_, i) => ({ tau: -i * T.stagger, sinkAt: upUntil, litAt: -Infinity }))
    let [begun, dark, most, slams, sinceHit, t] = [false, 0, 0, 0, 0, 0]
    const dt = 1 / 60
    for (; t < upUntil - T.riseS && hp.filter((h) => h > 0).length > 1; t += dt) {
      for (const [i, arm] of arms.entries()) {
        const prev = arm.tau
        arm.tau += dt
        if (hp[i] > 0 && nightSlamLands(arm, prev)) slams++
      }
      if (lightNextArm(arms, hp)) begun = true
      const lit = arms.flatMap((arm, i) => (hp[i] > 0 && arm.tau >= T.riseS && armLit(arm) ? [i] : []))
      most = Math.max(most, lit.length)
      if (begun && !lit.length) dark += dt
      sinceHit += dt
      if (hitEvery && lit.length && sinceHit >= hitEvery) {
        sinceHit = 0
        hp[lit.reduce((a, b) => (arms[a].tau - arms[a].litAt >= arms[b].tau - arms[b].litAt ? a : b))]--
      }
    }
    return { dark, most, slams }
  }

  it('lights an arm for a second and a half before it strikes, and no longer', () => {
    const arm: Striker = { tau: 2, sinkAt: upUntil, litAt: 2 }
    expect(armLit(arm)).toBe(true)
    arm.tau = 2 + LIT_S - 0.01
    expect(armLit(arm)).toBe(true)
    const before = arm.tau
    arm.tau = 2 + LIT_S + 0.01
    expect(armLit(arm)).toBe(false)
    expect(nightSlamLands(arm, before)).toBe(true)
    expect(nightSlamLands(arm, arm.tau)).toBe(false)
  })

  it('winds back all the while it is lit, then slams as by day', () => {
    const out = { emerge: 0, bend: 0, yaw: 0 }
    const still = { emerge: 0, bend: 0, yaw: 0 }
    const bend = (t: number) => tentacleFrame(out, 3 + t, upUntil, 0, 3).bend - tentacleFrame(still, 3 + t, upUntil, 0, -Infinity).bend
    expect(bend(KRAKEN_NIGHT.chargeS / 2)).toBeCloseTo(T.windup / 2)
    expect(bend(KRAKEN_NIGHT.chargeS)).toBeCloseTo(T.windup)
    expect(bend(LIT_S)).toBeCloseTo(T.slam)
  })

  it('an arm shot down while lit stops where it was, its slam never thrown', () => {
    const shot = 3 + KRAKEN_NIGHT.chargeS / 2
    const out = { emerge: 0, bend: 0, yaw: 0 }
    for (let tau = shot; tau < shot + T.sinkS; tau += 0.05) expect(Math.abs(tentacleFrame(out, tau, shot, 0, 3).bend)).toBeLessThan(1)
  })

  it('always has a lit arm once the first lights, never more than two, whatever the rider hits', () => {
    for (const hitEvery of [0, 0.34, 0.5, 1]) {
      const { dark, most } = fight(hitEvery)
      expect(dark, `a hit every ${hitEvery} s`).toBeLessThan(0.1)
      expect(most).toBeLessThanOrEqual(2)
    }
  })

  it('a rider who follows the glow at three hits a second beats every slam; one who shoots nothing takes them all', () => {
    expect(fight(0.34).slams).toBe(0)
    expect(fight(0).slams).toBeGreaterThanOrEqual(3)
  })
})

describe('head cycle', () => {
  it('rises out to the dome, bobs, and sinks back to its depth', () => {
    const out = { emerge: 0, y: 0 }
    expect(headFrame(out, -1, Infinity, 1).y).toBe(-KRAKEN_HEAD.depth)
    headFrame(out, KRAKEN_HEAD.riseS + 1, Infinity, 1)
    expect(out.emerge).toBeCloseTo(1)
    expect(Math.abs(out.y)).toBeLessThanOrEqual(KRAKEN_HEAD.bob)
    expect(headFrame(out, 10, 5, KRAKEN_HEAD.defeatSinkS).emerge).toBe(0)
  })
})

describe('Kraken spec', () => {
  it('exposes the five pads first, then only the eye', () => {
    let state = createBossState(KRAKEN)
    expect(exposedWeakPoints(state).map((w) => w.id)).toEqual(['pad-0', 'pad-1', 'pad-2', 'pad-3', 'pad-4'])
    for (const w of KRAKEN.weakPoints.filter((p) => p.phase === 0)) for (let h = 0; h < w.hp; h++) state = applyHit(state, w.id)
    expect(exposedWeakPoints(state).map((w) => w.id)).toEqual(['eye'])
    expect(KRAKEN.weakPoints.find((w) => w.id === 'eye')!.hp).toBe(5)
    expect(BOSS_SPECS.kraken).toBe(KRAKEN)
  })
})

describe('surfacing spots (level 3)', () => {
  const curve = createTrackCurve(shippedLevel('level3').track)
  const table = buildArcTable(curve)
  const groundFn = createTerrainSurface(
    createHeightFunction('ocean', sampleTrackPath((t) => curve.getPointAt(t))),
    getTerrainMeshSize('ocean'),
  )
  const index = buildTrackIndex(table)
  const avoid = seaObstacles(oceanLayout(groundFn, table))
  const rng = createRng(7)

  const riders = Array.from({ length: 60 }, (_, i) => indexAhead(table, 0, (i / 60) * table.length))
  const view = (at: number) => {
    const t = trackTangent(table, at)
    const h = Math.hypot(t.x, t.z) || 1
    return { camera: { x: table.x[at], y: table.y[at] + 6, z: table.z[at] }, forwardX: t.x / h, forwardZ: t.z / h }
  }
  const picks = riders.map((at) => {
    const v = view(at)
    const taken: Spot[] = []
    for (let n = 0; n < T.count; n++) {
      const spot: Spot = { x: 0, z: 0, outX: 0, outZ: 0 }
      if (pickSpot(spot, { ...v, index, groundFn, rng, kind: 'tentacle', taken, avoid, viewHalf: DESKTOP })) taken.push(spot)
    }
    return { ...v, taken }
  })

  it('finds room for three tentacles almost everywhere on the ride', () => {
    expect(picks.filter((p) => p.taken.length >= 3).length / picks.length).toBeGreaterThan(0.85)
  })

  it('surfaces the head at once almost everywhere, and within a few retries from anywhere on the ride', () => {
    let worst = 0
    let first = 0
    for (const start of riders) {
      let tries = 1
      for (let at = start; ; tries++) {
        const head: Spot = { x: 0, z: 0, outX: 0, outZ: 0 }
        if (pickSpot(head, { ...view(at), index, groundFn, rng, kind: 'head', taken: [], avoid, viewHalf: DESKTOP })) {
          expect(index.near(head.x, head.z, 45 + KRAKEN_HEAD.rx * 0.65)).toBe(false)
          break
        }
        at = indexAhead(table, at, 30)
        if (tries > 50) break
      }
      worst = Math.max(worst, tries)
      if (tries === 1) first++
    }
    expect(first / riders.length).toBeGreaterThan(0.7)
    expect(worst).toBeLessThanOrEqual(16)
  })

  it('in front of the rider, never on the rails or a tower, in the water and off the sea stacks', () => {
    for (const { camera, forwardX, forwardZ, taken } of picks) {
      for (const s of taken) {
        expect(index.near(s.x, s.z, 45 + T.baseRadius)).toBe(false)
        expect(index.near(s.x + s.outX * LENGTH * 0.9, s.z + s.outZ * LENGTH * 0.9, 45)).toBe(false)
        expect(groundFn(s.x, s.z)).toBeLessThan(-8)
        const dist = Math.hypot(s.x - camera.x, s.z - camera.z)
        expect(dist).toBeGreaterThanOrEqual(SPOTS.tentacle.distMin)
        expect(((s.x - camera.x) * forwardX + (s.z - camera.z) * forwardZ) / dist).toBeGreaterThan(Math.cos(0.46))
        for (const a of avoid) expect(Math.hypot(a.x - s.x, a.z - s.z)).toBeGreaterThanOrEqual(a.r + T.baseRadius)
      }
      for (let i = 0; i < taken.length; i++)
        for (let j = i + 1; j < taken.length; j++)
          expect(Math.hypot(taken[i].x - taken[j].x, taken[i].z - taken[j].z)).toBeGreaterThanOrEqual(170)
    }
  })

  it('on an upright phone two arms at a time find room where they stay by the aim as the rider nears them (#2287)', () => {
    // The run in to the drag, where the arms come up (38-40 s): straight, along +x.
    const camera = { x: -300, y: 70, z: 150 }
    for (let seed = 0; seed < 20; seed++) {
      const input = { camera, forwardX: 1, forwardZ: 0, index, groundFn, rng: createRng(seed), kind: 'tentacle' as const, avoid, viewHalf: PHONE }
      const taken: Spot[] = []
      for (let tries = 0; tries < 10 && taken.length < T.count; tries++) {
        const spot: Spot = { x: 0, z: 0, outX: 0, outZ: 0 }
        if (pickSpot(spot, { ...input, taken })) taken.push(spot)
      }
      expect(taken.length).toBeGreaterThanOrEqual(2)
      for (const { x, z } of taken) {
        expect(sideShare(camera, 1, 0, PHONE, x, z, NARROW.ahead)).toBeLessThanOrEqual(NARROW.aim)
        expect(sideShare(camera, 1, 0, PHONE, x, z, 0)).toBeLessThan(NARROW.aim)
      }
    }
  })

  it('counts a point level with the rider or behind as out of the view', () => {
    const at = { x: 0, y: 0, z: 0 }
    expect(sideShare(at, 1, 0, 0.5, 100, 25, 0)).toBeCloseTo(0.5)
    expect(sideShare(at, 1, 0, 0.5, 100, -25, 50)).toBeCloseTo(1)
    expect(sideShare(at, 1, 0, 0.5, 100, 0, 100)).toBe(Infinity)
  })
})

describe('Dragged Under (#1376)', () => {
  const track = shippedLevel('level3').track
  const table = withDragUnder(buildArcTable(createTrackCurve(track)), track.dragUnder)
  const span = dragSpan(table)!

  it("reads the fight run's dive under the lagoon from the track, not the glass tunnel", () => {
    expect(span).not.toBeNull()
    // The fight run heads east under the lagoon's north half; the glass tunnel runs west along the south side.
    expect(span.dirX).toBeGreaterThan(0.95)
    expect(span.z).toBeGreaterThan(0)
    // A short dive (#2075): the rider is out again before the head's lead runs past its end.
    expect(span.length).toBeGreaterThan(-SURFACE.from + 100)
    expect(span.length).toBeLessThan(UNDER.lead)
    // It starts where the rails meet the sea, on or after where the track names the plunge.
    const start = table.x.findIndex((x, i) => x === span.x && table.z[i] === span.z)
    expect(start).toBeGreaterThanOrEqual(table.dragUnder!.from)
    expect(table.y[start]).toBeLessThan(WATER_Y)
    expect(table.y[start - 1]).toBeGreaterThanOrEqual(WATER_Y)
    expect(dragAlong(span, span.x + span.dirX * 100, span.z + span.dirZ * 100)).toBeCloseTo(100)
  })

  it('has no span on a track without `dragUnder`, however deep its rails run', () => {
    expect(dragSpan(buildArcTable(createTrackCurve(track)))).toBeNull()
    const deeper = { ...table, dragUnder: undefined, y: table.y.map((y) => y - 100) }
    expect(dragSpan(deeper)).toBeNull()
  })

  /** The rider as the head starts surfacing at the climb out. */
  const out = [span.length + SURFACE.from, span.x + span.dirX * span.length, span.z + span.dirZ * span.length] as const

  it('goes under only with the rider near the sea\'s edge: at the boss\'s arrival, not from the station or past the stretch', () => {
    const at = (second: number) => {
      const beat = track.rideV2!.beats!.find((b) => b.second === second)!
      const i = indexAtT(table, beat.at)
      return [dragAlong(span, table.x[i], table.z[i]), table.x[i], table.z[i]] as const
    }
    expect(goesUnder(span, ...at(40))).toBe(true)
    expect(goesUnder(span, ...at(46.5))).toBe(true)
    expect(goesUnder(span, dragAlong(span, table.x[0], table.z[0]), table.x[0], table.z[0])).toBe(false)
    expect(goesUnder(span, ...at(48.5))).toBe(true)
    expect(goesUnder(span, ...out)).toBe(false)
  })

  it('lets the arms go once the grip is up over the rails, not while the rider still fights them on the surface (#1747)', () => {
    const at = (second: number) => {
      const beat = track.rideV2!.beats!.find((b) => b.second === second)!
      const i = indexAtT(table, beat.at)
      return [dragAlong(span, table.x[i], table.z[i]), table.x[i], table.z[i]] as const
    }
    expect(armsLetGo(span, ...at(40))).toBe(false)
    expect(armsLetGo(span, GRIP.riseTo - 1, span.x, span.z)).toBe(false)
    // From where the rails meet the sea: the head still has room to go under with the rider.
    expect(armsLetGo(span, 0, span.x, span.z)).toBe(true)
    expect(armsLetGo(span, ...out)).toBe(false)
  })

  it('ignores a later deep stretch: the span is the one the track names', () => {
    const tail = Math.floor(table.count * 0.95)
    const later = { ...table, y: table.y.map((y, i) => (i >= tail ? -50 : y)) }
    expect(dragSpan(later)).toEqual(span)
  })

  it('grips: down until the rise, wrapped over the rails while held, hauled under after the rider passes', () => {
    const f = frame()
    expect(gripFrame(f, GRIP.riseFrom - 1).emerge).toBe(0)
    gripFrame(f, (GRIP.riseTo + GRIP.haulFrom) / 2)
    expect(f.emerge).toBeCloseTo(1)
    expect(f.bend).toBeCloseTo(GRIP.wrap)
    // Held, the arch's top stands over the rails (`side` out from the base) and the tip is in the sea beyond them.
    const chain = layChain(createChain(), f.emerge, f.bend)
    let top = 0
    for (let k = 1; k <= T.segments; k++) if (chain.y[k] > chain.y[top]) top = k
    expect(Math.abs(chain.u[top] - GRIP.side)).toBeLessThan(40)
    expect(chain.y[top]).toBeGreaterThan(60)
    expect(chain.u[T.segments]).toBeGreaterThan(GRIP.side)
    expect(chain.y[T.segments]).toBeLessThan(0)
    expect(gripFrame(f, (GRIP.haulFrom + GRIP.haulTo) / 2).emerge).toBeLessThan(0.75)
    expect(gripFrame(f, GRIP.haulTo + 1).emerge).toBe(0)
  })

  it('opens and shuts the eye round and round, open most of the time', () => {
    expect(eyeShut(0)).toBe(false)
    expect(eyeShut(UNDER.openS + 0.01)).toBe(true)
    expect(eyeShut(UNDER.openS + UNDER.shutS + 0.01)).toBe(false)
    expect(UNDER.openS).toBeGreaterThan(UNDER.shutS)
  })

  it('holds the eye open RAM.holdS from the freed whale\'s ram, its first shut that much later; unfreed, the cycle is unchanged (#1486)', () => {
    expect(RAM.at).toBeLessThan(UNDER.openS)
    const firstShut = (rammed: boolean) => {
      for (let t = 0; t < 20; t += 0.01) if (eyeShutUnder(t, rammed)) return t
      return Infinity
    }
    expect(firstShut(false)).toBeCloseTo(UNDER.openS, 1)
    expect(firstShut(true)).toBeCloseTo(UNDER.openS + RAM.holdS, 1)
    let held = true
    for (let t = RAM.at; t < RAM.at + RAM.holdS; t += 0.01) held &&= !eyeShutUnder(t, true)
    expect(held).toBe(true)
    let same = true
    for (let t = 0; t < 12; t += 0.01) same &&= eyeShutUnder(t, false) === eyeShut(t)
    expect(same).toBe(true)
  })

  it('lands the ram once, at RAM.at, the whale at the head then and gone after it has left', () => {
    expect(ramHitBetween(RAM.at - 0.01, RAM.at)).toBe(true)
    expect(ramHitBetween(RAM.at, RAM.at + 0.01)).toBe(false)
    const f = { show: false, reach: 0, sink: 0 }
    expect(ramFrame(f, RAM.at - RAM.chargeS - 0.01).show).toBe(false)
    expect(ramFrame(f, RAM.at - RAM.chargeS + 0.01)).toMatchObject({ show: true, sink: 0 })
    expect(f.reach).toBeLessThan(0.05)
    expect(ramFrame(f, RAM.at)).toMatchObject({ show: true, reach: 1, sink: 0 })
    let closing = true
    let last = -1
    for (let t = RAM.at - RAM.chargeS; t <= RAM.at; t += 0.01) {
      closing &&= ramFrame(f, t).reach >= last
      last = f.reach
    }
    expect(closing).toBe(true)
    expect(ramFrame(f, RAM.at + RAM.leaveS * 0.5).sink).toBeGreaterThan(0)
    expect(ramFrame(f, RAM.at + RAM.leaveS + 0.01).show).toBe(false)
  })

  it('hangs the head over the run, its eye under the surface and over the rider, facing back at them', () => {
    const head = headUnder({ x: 0, y: 0, z: 0 }, span, UNDER.lead)
    const eyeY = head.y + UNDER_EYE.y
    expect(eyeY).toBeCloseTo(UNDER.eyeY)
    expect(eyeY).toBeLessThan(0)
    let deepest = 0
    for (let i = 0; i < table.count; i++) {
      const along = dragAlong(span, table.x[i], table.z[i])
      if (along > 0 && along < span.length) deepest = Math.min(deepest, table.y[i])
    }
    expect(eyeY).toBeGreaterThan(deepest + 2 * 6)
    expect(dragAlong(span, head.x, head.z)).toBeCloseTo(UNDER.lead + UNDER_EYE.out)
  })

  it('surfaces beside the rails as the rider climbs out, upright at the sea, so its fall is seen from above it (#2075)', () => {
    expect(surfacing(span, span.length + SURFACE.from)).toBe(0)
    expect(surfacing(span, span.length + SURFACE.to)).toBe(1)
    const head = headUnder({ x: 0, y: 0, z: 0 }, span, span.length + SURFACE.to + UNDER.lead, 1)
    expect(head.y).toBeCloseTo(0)
    // Off the rails' line by more than its half width, so the climb out passes beside it.
    expect(Math.abs((head.x - span.x) * span.dirZ - (head.z - span.z) * span.dirX)).toBeGreaterThan(KRAKEN_HEAD.rx)
    const upright = tippedEye({ y: 0, out: 0 }, 0)
    expect(upright.y).toBeCloseTo(KRAKEN_HEAD.eyeUp)
    expect(upright.out).toBeCloseTo(KRAKEN_HEAD.eyeOut)
  })

  it('beaten, it drops back to its resting place and in to the rails as it sinks, still going under when the run ends (#2287)', () => {
    const { rx, ry, depth, defeatSinkS } = KRAKEN_HEAD
    expect(BOSS_KILL_HOLD_SECONDS).toBeLessThan(defeatSinkS)
    const straight = { x: 0, z: 0, dirX: 1, dirZ: 0, length: 155 }
    for (let s = 0; s <= 1; s += 0.02) {
      const head = headUnder({ x: 0, y: 0, z: 0 }, straight, 400, 1, s)
      // The dome's half-width at the rails' height, about 30 over the sea on the climb out.
      const up = (30 + depth * s) / ry
      expect(Math.abs(head.z)).toBeGreaterThan(up < 1 ? rx * Math.sqrt(1 - up * up) : 0)
    }
    expect(Math.abs(headUnder({ x: 0, y: 0, z: 0 }, straight, 400, 1, 1).z)).toBeCloseTo(UNDER.side)
    expect(fallAlong(300, 0.5)).toBeCloseTo(300 + FALL.rate / 2)
    expect(fallAlong(300, 60)).toBe(FALL.along)
    expect(fallAlong(FALL.along + 40, 1)).toBe(FALL.along + 40)
  })

  it('beaten, its eye rides on top as it rolls back, and its limp arms are up until it is under (#3207)', () => {
    const { depth, eyeUp, eyeRadius } = KRAKEN_HEAD
    const eye = tippedEye({ y: 0, out: 0 }, beatenTilt(0, BEATEN.rollS, riderDry(BEATEN.dryTo)))
    // To a rider still under the sea the eye stays under it too.
    expect(tippedEye({ y: 0, out: 0 }, beatenTilt(0, BEATEN.rollS, riderDry(BEATEN.dryFrom))).y).toBeLessThan(0)
    expect(eye.y).toBeGreaterThan(eyeUp * 2)
    const chain = createChain()
    const tip = (t: number, sunk: number) => Math.max(...layChain(chain, limpArm({ emerge: 0, bend: 0, yaw: 0 }, t, sunk, 1).emerge, BEATEN.bendTo).y)
    // Half the eye still over the sea: so is the arch of each arm.
    const sunk = eye.y / depth
    expect(tip(BEATEN.riseS, 0)).toBeGreaterThan(150)
    expect(tip(BEATEN.droopS, sunk)).toBeGreaterThan(0)
    expect(tip(BEATEN.droopS, 1)).toBeLessThan(0)
    for (const arms of [BEATEN.wide, BEATEN.narrow]) {
      expect(arms.length).toBeGreaterThanOrEqual(2)
      // None in front of the eye.
      for (const a of arms) if (a.front > 0) expect(Math.abs(a.side)).toBeGreaterThan(eyeRadius + KRAKEN_TENTACLE.baseRadius)
    }
  })

  it('turns the short way round', () => {
    expect(turnToward(3, -3, 1)).toBeCloseTo(-3 + 2 * Math.PI)
    expect(turnToward(3, -3, 0.5)).toBeCloseTo(Math.PI)
    expect(turnToward(0, 1, 0.5)).toBeCloseTo(0.5)
  })
})

describe('an arm stands lower while its pad is high in the view (#2031)', () => {
  it('stays up while its pad is low enough, or the view has it below its waterline', () => {
    expect(padDrop(0, -0.2, PAD_LOW.ndc, 1)).toBe(0)
    expect(padDrop(0, 0.3, 0.1, 1)).toBe(0)
  })

  it('lowers so the pad, linear between waterline and full height, sits at PAD_LOW.ndc', () => {
    const water = 0.3
    const top = 0.6
    const drop = padDrop(0, water, top, 1)
    expect(drop * LENGTH).toBeLessThan(PAD_LOW.top * PAD_LOW.maxDrop)
    expect(water + ((top - water) * (PAD_LOW.top - drop * LENGTH)) / PAD_LOW.top).toBeCloseTo(PAD_LOW.ndc)
  })

  it('keeps the pad over the water: at most maxDrop of its height', () => {
    expect(padDrop(0, 0.44, 0.9, 1) * LENGTH).toBeCloseTo(PAD_LOW.top * PAD_LOW.maxDrop)
  })

  it('moves at PAD_LOW.rate', () => {
    expect(padDrop(0, 0.3, 0.9, 0.1)).toBeCloseTo(PAD_LOW.rate * 0.1)
    expect(padDrop(0.3, 0.3, 0.1, 0.1)).toBeCloseTo(0.3 - PAD_LOW.rate * 0.1)
  })

  it('lowering emerge by drop lowers the pad segment by drop arm lengths', () => {
    const drop = 0.3
    const up = layChain(createChain(), 1, 0.2).y[T.padSegment]
    const low = layChain(createChain(), 1 - drop, 0.2).y[T.padSegment]
    expect(up - low).toBeCloseTo(drop * LENGTH)
  })
})
