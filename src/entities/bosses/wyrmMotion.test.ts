import { describe, expect, it } from 'vitest'
import { createEchoPings, emitPing } from '@/combat/echo'
import type { Point3 } from '@/utils/vec3'
import { MINE_WYRM } from './bossSpecs'
import { HEAD_RADIUS, SEGMENT_RADIUS } from './wyrmAssets'
import { COIL_BEATS, COIL_LUNGE, COIL_RISE } from './wyrmCoil.hot'
import {
  CRYSTAL_SEGMENTS, HEART_WEAVE, HUNT_PERIOD, Stage, WYRM_FRAME, WYRM_HEAR, WYRM_HEART, WYRM_HUNT, WYRM_RISE, archAmount, archWay, biteBetween, bodyBends, bodyPoint,
  clampToFrame, crystalsShut,
  earFlare, heartLight, heartWeave, huntAt, lungeReach, pickLungeTarget, rearAmount, segmentGirth, segmentT, sinkDepth, tailAt, tellBegan, type HuntState,
} from './wyrmMotion.hot'

const hunt = (age: number): HuntState => huntAt({ stage: Stage.Idle, k: 0, cycle: -1 }, age)
const cam = { x: 0, y: 200, z: 0 }
const north = { x: 0, z: -1 }
/** Its head's middle to its first segment (`MineWyrm.tsx`). */
const NECK = SEGMENT_RADIUS * 0.9

describe('mine wyrm motion', () => {
  it('hunts in a cycle: waits, rears, strikes, bites, draws back, dives', () => {
    const t0 = WYRM_HUNT.first
    expect(hunt(t0 + 0.1).stage).toBe(Stage.Idle)
    expect(hunt(t0 + WYRM_HUNT.idleS + 0.1).stage).toBe(Stage.Tell)
    const lunge = t0 + WYRM_HUNT.idleS + WYRM_HUNT.tellS
    expect(hunt(lunge + 0.01).stage).toBe(Stage.Lunge)
    expect(lungeReach(hunt(lunge + WYRM_HUNT.lungeS + 0.05))).toBe(1)
    expect(rearAmount(hunt(lunge - 0.05))).toBeGreaterThan(0.9)
    const dive = t0 + HUNT_PERIOD - WYRM_HUNT.diveS
    expect(hunt(dive + 0.2).stage).toBe(Stage.Dive)
    expect(hunt(t0 + HUNT_PERIOD + 0.1)).toMatchObject({ stage: Stage.Idle, cycle: 1 })
  })

  it('shuts its crystals only while it dives, open over three quarters of each hunt', () => {
    let open = 0
    const steps = 1000
    for (let i = 0; i < steps; i++) if (!crystalsShut(hunt(WYRM_HUNT.first + (i / steps) * HUNT_PERIOD))) open++
    expect(open / steps).toBeGreaterThan(0.75)
    expect(crystalsShut(hunt(WYRM_HUNT.first + HUNT_PERIOD - WYRM_HUNT.diveS / 2))).toBe(true)
  })

  /** How far past his head's middle, as the rider sees it, each back crystal stands with his head at a strike's end for `aim`. */
  const crystalsPastHead = (aim: Point3, tail: number, arch: number) => {
    const head = clampToFrame({ ...aim }, cam, north)
    const away = Math.hypot(head.x, head.y - cam.y, head.z)
    const face = { x: -head.x / away, y: (cam.y - head.y) / away, z: -head.z / away }
    const neck = { x: head.x - face.x * NECK, y: head.y - face.y * NECK, z: head.z - face.z * NECK }
    const [root, b, c, p] = Array.from({ length: 4 }, () => ({ x: 0, y: 0, z: 0 }))
    tailAt(root, cam, north, tail, () => 0)
    bodyBends(b, c, root, neck, face, north, archWay({ right: 0, up: 0 }, head, cam, north, tail), arch)
    return CRYSTAL_SEGMENTS.map((i) => {
      bodyPoint(p, root, b, c, neck, segmentT(i))
      p.y += SEGMENT_RADIUS * segmentGirth(i) * 0.95
      const along = -(p.x * face.x + (p.y - cam.y) * face.y + p.z * face.z)
      return (Math.sqrt(p.x ** 2 + (p.y - cam.y) ** 2 + p.z ** 2 - along ** 2) / along) * away
    })
  }

  it('arches its back clear of its head in a strike, at the car or at an echo, so no crystal hides behind it (#3297)', () => {
    const echoes = [cam, { x: 0, y: 550, z: -900 }, { x: 60, y: 260, z: -900 }, { x: -700, y: 300, z: -900 }, { x: 700, y: 300, z: -1200 }, { x: 0, y: 150, z: -1300 }]
    for (const aim of echoes) for (const tail of [-1, 1]) {
      expect(Math.min(...crystalsPastHead(aim, tail, 1))).toBeGreaterThan(HEAD_RADIUS)
    }
    expect(Math.max(...crystalsPastHead(cam, 1, 0))).toBeLessThan(HEAD_RADIUS)
  })

  it('opens a missed crystal again within 1.5 s: only its dive takes one away, its back up before a strike and to the end of it (#3297)', () => {
    let arch = 0
    let gone = 0
    let longest = 0
    for (let t = WYRM_HUNT.first; t < WYRM_HUNT.first + 3 * HUNT_PERIOD; t += 1 / 60) {
      const h = hunt(t)
      arch = archAmount(arch, h, 1 / 60)
      const behindHead = h.stage >= Stage.Lunge && h.stage <= Stage.Back && arch < 0.9
      gone = crystalsShut(h) || behindHead ? gone + 1 / 60 : 0
      longest = Math.max(longest, gone)
    }
    expect(longest).toBeLessThan(1.5)
  })

  it('bites once a hunt and latches what it heard once a tell', () => {
    let bites = 0
    let tells = 0
    let prev = hunt(0)
    for (let t = 0.02; t < WYRM_HUNT.first + 3 * HUNT_PERIOD; t += 1 / 60) {
      const now = hunt(t)
      if (biteBetween(prev, now)) bites++
      if (tellBegan(prev, now)) tells++
      prev = now
    }
    expect(bites).toBe(3)
    expect(tells).toBe(3)
  })

  it('hears the newest echo not off its own body, within its hearing and this run, else none (the car)', () => {
    const pings = createEchoPings()
    const head = { x: 0, y: 300, z: -900 }
    const out = { x: 0, y: 0, z: 0 }
    expect(pickLungeTarget(pings.list, 1, [head], out)).toBe(false)
    emitPing(pings, 600, 200, -1000, 1)
    emitPing(pings, -400, 250, -800, 2)
    expect(pickLungeTarget(pings.list, 2.5, [head], out)).toBe(true)
    expect(out).toEqual({ x: -400, y: 250, z: -800 })
    emitPing(pings, head.x + 50, head.y, head.z, 2.5)
    expect(pickLungeTarget(pings.list, 2.6, [head], out)).toBe(true)
    expect(out.x).toBe(-400)
    expect(pickLungeTarget(pings.list, 2.5 + WYRM_HEAR.seconds + 0.1, [head], out)).toBe(false)
    expect(pickLungeTarget(pings.list, 0.5, [head], out)).toBe(false)
  })

  it("keeps its strike in the rider's frame: an echo behind or wide is pulled in front, the car a bite short, one in frame unchanged", () => {
    const behind = clampToFrame({ x: 100, y: 200, z: 800 }, cam, north)
    expect(-behind.z).toBe(WYRM_FRAME.minAhead)
    const wide = clampToFrame({ x: 2000, y: 1500, z: -1000 }, cam, north)
    expect(wide.x).toBeCloseTo(WYRM_FRAME.sideShare * 1000)
    expect(wide.y).toBe(cam.y + WYRM_FRAME.above)
    const far = clampToFrame({ x: 0, y: 200, z: -5000 }, cam, north)
    expect(-far.z).toBe(WYRM_FRAME.maxAhead)
    const car = clampToFrame({ ...cam }, cam, north)
    expect(car).toEqual({ x: 0, y: 200, z: -WYRM_FRAME.minAhead })
    expect(clampToFrame({ x: -300, y: 260, z: -900 }, cam, north)).toEqual({ x: -300, y: 260, z: -900 })
  })

  it('flares its ears through the tell and when it hears an echo', () => {
    expect(earFlare(hunt(WYRM_HUNT.first + 0.1), 10)).toBe(0)
    expect(earFlare(hunt(WYRM_HUNT.first + WYRM_HUNT.idleS + WYRM_HUNT.tellS * 0.6), 10)).toBe(1)
    expect(earFlare(hunt(WYRM_HUNT.first + 0.1), 0.05)).toBeGreaterThan(0.4)
  })

  it('bursts out of the rock, sinks through its dives and its heart dive, and sinks away on defeat', () => {
    const idle = hunt(WYRM_HUNT.first + 0.2)
    expect(sinkDepth(0, idle, -1, 0)).toBeCloseTo(WYRM_RISE.depth)
    expect(sinkDepth(WYRM_RISE.riseS, idle, -1, 0)).toBe(0)
    expect(sinkDepth(10, hunt(WYRM_HUNT.first + HUNT_PERIOD - WYRM_HUNT.diveS / 2), -1, 0)).toBeCloseTo(WYRM_HUNT.sink)
    expect(sinkDepth(10, idle, -1, 1)).toBeCloseTo(WYRM_HUNT.sink)
    expect(sinkDepth(10, idle, 5, 0)).toBeGreaterThan(WYRM_HUNT.sink)
  })

  it('swings the first heart to one side, then to the other by turns, without a jump', () => {
    const { first, every, moveS } = HEART_WEAVE
    expect(heartWeave(0)).toBe(0)
    expect([0, 1, 2, 3].map((n) => heartWeave(first + n * every + moveS))).toEqual([-1, 1, -1, 1])
    for (let t = 0; t < 10; t += 1 / 60) expect(Math.abs(heartWeave(t + 1 / 60) - heartWeave(t))).toBeLessThan(0.1)
  })

  it('lights the cavern as a heart is bared and darkens it as the heart breaks, within a beat and never in a flash', () => {
    let light = 0
    for (const bare of [true, false]) {
      for (let t = 0; t < 1; t += 1 / 60) {
        const next = heartLight(light, bare, 1 / 60)
        expect(Math.abs(next - light)).toBeLessThan(0.1)
        light = next
      }
      expect(light).toBeCloseTo(bare ? 1 : 0, 1)
    }
  })

  // 10.5 s, not #2038's 12: the second its crystals were open in the rock and the half second its heart stayed shut in
  // the Coil's rise were seconds out of sight, not fight (#2074).
  // 9.5 s, not 10.5, for shorter waits out of sight (#2854); bats take some of a real player's hits, 11.9 s in the ride review.
  it('lasts 9.5 to 15 s at 3 hits a second with its dives and lunges shut, and is done in 20 s at 2 a second', () => {
    const fight = (hitsPerSecond: number) => {
      const crystals = MINE_WYRM.weakPoints.filter((w) => w.phase === 0).reduce((n, w) => n + w.hp, 0)
      const coil = MINE_WYRM.weakPoints.filter((w) => w.phase > 0).reduce((n, w) => n + w.hp, 0)
      const shut = COIL_RISE.heartOpenS + (COIL_BEATS.length - 1) * COIL_LUNGE.openS
      let t = WYRM_RISE.openS
      let hits = 0
      while (hits < crystals) {
        if (!crystalsShut(hunt(t))) hits += hitsPerSecond / 60
        t += 1 / 60
      }
      return t + WYRM_HEART.diveS / 2 + shut + coil / hitsPerSecond
    }
    expect(fight(3)).toBeGreaterThanOrEqual(9.5)
    expect(fight(3)).toBeLessThanOrEqual(15)
    expect(fight(2)).toBeLessThanOrEqual(20)
  })
})
