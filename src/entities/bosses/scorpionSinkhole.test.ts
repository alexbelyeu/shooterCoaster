import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { desertObstacles, layoutDesert } from '@/levels/environments/biomes/desert/desertLayout'
import { RUN_SECONDS } from '@/levels/pacing'
import { createHeightFunction, sampleTrackPath } from '@/utils/terrainNoise'
import { drawnTerrain } from '@/utils/thinTerrain'
import { BOSS_KILL_HOLD_SECONDS } from '@/levels/bossWin'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { GIANT_SCORPION } from './bossSpecs'
import { SCORPION_BODY, SCORPION_RISE } from './scorpionMotion.hot'
import { BREACH, breachLift, FALL, fallLift, fallPitch, firstHole, holeHarm, HOLES, offSinkhole, PLOUGH, PLOUGH_HARM, ploughSpare, sinkDepth, SINKHOLE, sinkholeHeight, sinkholeOpen, sinkholePerch } from './scorpionSinkhole'

const D = 180 / Math.PI

describe('scorpionSinkhole', () => {
  const track = shippedLevel('level2').track
  const curve = createTrackCurve(track)
  const table = buildArcTable(curve)
  const profile = rideProfile(table, rideModel(track, table), 70)
  const rate = (profile.length - 1) / 70
  const at = (s: number) => {
    const t = Math.min(1, profile[Math.round(s * rate)] / table.length)
    const p = curve.getPointAt(t).clone()
    const q = curve.getPointAt(Math.min(1, t + 0.002))
    return { p, fx: q.x - p.x, fz: q.z - p.z }
  }

  /** When the ride reaches track fraction `t`, s. */
  const reaches = (t: number) => {
    let s = 0
    while (profile[Math.round(s * rate)] / table.length < t) s += 0.05
    return s
  }
  /** The widest the stinger stands off the rider's heading at `hole` over `from`..`to` s, degrees. */
  const widest = (hole: (typeof HOLES)[number], from: number, to: number) => {
    const perch = { x: 0, z: 0 }
    let worst = 0
    for (let s = from; s <= to; s += 0.25) {
      const { p, fx, fz } = at(s)
      sinkholePerch(perch, hole, p, { x: fx, z: fz }, SINKHOLE.slide)
      const dx = perch.x - p.x
      const dz = perch.z - p.z
      const cos = (fx * dx + fz * dz) / (Math.hypot(fx, fz) * Math.hypot(dx, dz))
      worst = Math.max(worst, Math.acos(Math.min(1, cos)) * D)
    }
    return worst
  }

  it('keeps ground clutter off the mouth and lip of both holes', () => {
    for (const { x, z } of HOLES) {
      expect(offSinkhole({ x: x + 8, z })).toBe(false)
      expect(offSinkhole({ x, z: z + SINKHOLE.radius + SINKHOLE.lip - 1 })).toBe(false)
      expect(offSinkhole({ x, z: z + SINKHOLE.radius + SINKHOLE.lip + 1 })).toBe(true)
    }
  })

  it('keeps the funnel and its lip off the rails, the landmarks and the mesas', () => {
    const trackSamples = sampleTrackPath((t) => curve.getPointAt(t))
    const ground = drawnTerrain('desert', createHeightFunction('desert', trackSamples), trackSamples).surface
    const obstacles = desertObstacles(layoutDesert(ground, table).mesas)
    for (const { x, z } of HOLES) {
      let nearest = Infinity
      for (let i = 0; i <= 4000; i++) {
        const p = curve.getPointAt(i / 4000)
        nearest = Math.min(nearest, Math.hypot(p.x - x, p.z - z))
      }
      expect(nearest).toBeGreaterThan(SINKHOLE.radius + SINKHOLE.lip + 20)
      for (const o of obstacles) expect(Math.hypot(o.x - x, o.z - z) - o.r).toBeGreaterThan(SINKHOLE.radius + SINKHOLE.lip)
    }
  })

  it('puts the stinger ahead of the rider from the earliest dive (fromT) through the final lift to 51.5 s', () => {
    // The earliest the stinger can stand in the throat: the ride reaches `fromT` and the dive takes `diveS`.
    const diveAt = reaches(HOLES[0].fromT[0])
    expect(diveAt, 'the dive can start no sooner than the final lift').toBeGreaterThan(43)
    // Inside a 16:9 frame's ~56° half width, with the frame's margin.
    expect(widest(HOLES[0], diveAt + SINKHOLE.diveS, 51.5)).toBeLessThan(48)
  })

  it("opens a second hole as the first leaves the view, ahead to the run's end (#2335)", () => {
    // It goes under in the first (`diveS`), then takes `diveS` to come up in the second.
    // Half widths off the heading, and the first's angle there: the camera looks ~9° into the turn, which adds to the first's.
    for (const [view, half, left] of [[0, 56, 40], [1, 29, 11]] as const) {
      const leaveAt = reaches(HOLES[1].fromT[view])
      expect(widest(HOLES[0], leaveAt, leaveAt), 'the first is at the edge of the frame').toBeGreaterThan(left)
      const upAt = leaveAt + 2 * SINKHOLE.diveS
      expect(widest(HOLES[1], upAt + 0.5, RUN_SECONDS)).toBeLessThan(half)
      expect(RUN_SECONDS - upAt, 'time to beat it').toBeGreaterThan(5)
    }
  })

  it('keeps the perch in the throat', () => {
    const perch = { x: 0, z: 0 }
    for (const hole of HOLES) {
      sinkholePerch(perch, hole, { x: hole.x + 900, z: hole.z }, { x: 0, z: 1 }, SINKHOLE.slide)
      expect(Math.hypot(perch.x - hole.x, perch.z - hole.z)).toBeCloseTo(SINKHOLE.slide)
      sinkholePerch(perch, hole, { x: hole.x + 900, z: hole.z + 20 }, { x: -1, z: 0 }, SINKHOLE.slide)
      expect(Math.hypot(perch.x - hole.x, perch.z - hole.z)).toBeCloseTo(20)
    }
  })

  it('ploughs with its stinger over the sand until the hole opens, then dives; hole to hole it stays under (#2354)', () => {
    const base = SCORPION_BODY.tailBase[0] - sinkDepth(1, -1, false)
    expect(base, "the stinger's root clears the furrow, so a sight line reaches it").toBeGreaterThan(PLOUGH.height)
    expect(base - 18, 'its bulb, 18 below the root, sits in the furrow').toBeLessThan(PLOUGH.height)
    expect(sinkDepth(0, -1, false)).toBe(0)
    expect(sinkDepth(1, SINKHOLE.diveS, false)).toBe(SCORPION_RISE.depth)
    expect(sinkDepth(1, 0, true)).toBe(SCORPION_RISE.depth)
  })

  it('stays open to three hits a second for most of the furrow, shuts on a faster gun, and keeps three hits for the sinkhole (#2424, #2910)', () => {
    const stinger = GIANT_SCORPION.weakPoints.find((w) => w.id === 'stinger')!
    const shoot = (hitsPerSecond: number, seconds: number) => {
      let hp = stinger.hp
      let due = 0
      let shut = 0
      const steps = seconds * 60
      for (let i = 1; i <= steps; i++) {
        due += hitsPerSecond / 60
        if (hp < ploughSpare(i / 60)) shut++
        else if (due >= 1) {
          hp -= PLOUGH_HARM
          due = 0
        }
      }
      return { hp, shut: shut / steps }
    }
    expect(shoot(3, 4.5).shut).toBeLessThan(0.05)
    expect(shoot(16, 4.5).shut).toBeGreaterThan(0.5)
    expect(Math.ceil(shoot(16, 20).hp), 'hits left for the sinkhole').toBe(3)
  })

  it('makes straight for the second hole when the rider is too late for the first (#3233)', () => {
    for (const view of [0, 1] as const) {
      expect(firstHole(HOLES[0].fromT[view], view)).toBe(0)
      expect(firstHole(HOLES[1].fromT[view], view)).toBe(1)
    }
    expect(firstHole(0.898, 0), "the pacing gate's player, 49 s").toBe(0)
    expect(firstHole(0.923, 1), 'a hit a second on a phone, 52 s').toBe(1)
  })

  it('falls in five shots to a rider who broke its claws 2.5 s late, in nine to one on time (#3233)', () => {
    const stinger = GIANT_SCORPION.weakPoints.find((w) => w.id === 'stinger')!
    const [from] = HOLES[0].fromT
    expect(Math.ceil(stinger.hp / holeHarm(0, from - 0.02, 0))).toBe(9)
    expect(Math.ceil(stinger.hp / holeHarm(0, from + 0.0195, 0))).toBe(5)
    expect(holeHarm(0, 1, 0)).toBe(2)
  })

  it('falls to one hit a second in the last hole, wide or upright, with a second and a half to spare (#3359)', () => {
    const stinger = GIANT_SCORPION.weakPoints.find((w) => w.id === 'stinger')!
    for (const view of [0, 1] as const) {
      const upAt = reaches(HOLES[1].fromT[view]) + SINKHOLE.diveS
      expect(upAt + Math.ceil(stinger.hp / holeHarm(1, 0.92, view)), `view ${view}`).toBeLessThan(RUN_SECONDS - 1.5)
    }
  })

  it('opens from the dive', () => {
    expect(sinkholeOpen(-1)).toBe(0)
    expect(sinkholeOpen(0)).toBe(0)
    expect(sinkholeOpen(SINKHOLE.openS)).toBe(1)
  })

  it('breaches out of the second hole, then settles back on its stub (#3093)', () => {
    expect(breachLift(0)).toBe(0)
    expect(breachLift(1.2)).toBe(BREACH.up)
    expect(breachLift(BREACH.dropAt + BREACH.dropS)).toBe(0)
  })

  it('throws the beaten scorpion up, then drags it under, still going 1.5 s after the kill (#2322)', () => {
    expect(fallLift(FALL.heaveS)).toBeCloseTo(FALL.up)
    expect(fallLift(1.5)).toBeLessThan(fallLift(1))
    expect(fallLift(1.5)).toBeGreaterThan(FALL.up - FALL.down)
    expect(fallLift(FALL.goneS)).toBeCloseTo(FALL.up - FALL.down)
    expect(FALL.goneS, 'it and the hole are still there as the run ends').toBeGreaterThan(BOSS_KILL_HOLD_SECONDS)
    expect(fallPitch(0)).toBeGreaterThan(0)
    expect(fallPitch(FALL.goneS)).toBeLessThan(-0.8)
  })

  it('shapes a funnel down to its depth, back to the ground at the mouth, a lip beyond', () => {
    expect(sinkholeHeight(0, 1)).toBeCloseTo(-SINKHOLE.depth)
    expect(sinkholeHeight(0, 0)).toBeCloseTo(0)
    expect(sinkholeHeight(SINKHOLE.radius, 1)).toBeCloseTo(0)
    expect(sinkholeHeight(SINKHOLE.radius + SINKHOLE.lip / 2, 1)).toBeCloseTo(SINKHOLE.lipHeight)
    expect(sinkholeHeight(SINKHOLE.radius + SINKHOLE.lip, 1)).toBeCloseTo(0)
    expect(sinkholeHeight(SINKHOLE.radius / 2, 1)).toBeLessThan(sinkholeHeight(SINKHOLE.radius * 0.75, 1))
  })
})
