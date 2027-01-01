import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { applyHit, bossMaxScore, createBossState, currentPhase, exposedWeakPoints } from './bossModel'
import { ROC_LAYOUT, STORM_ROC } from './bossSpecs'
import {
  BEAT_SWING, CARRY, GUST, HANG, PRESS_AT_S, PRESS_LATE_S, ROC, ROC_CARRY, ROC_FALL, ROC_NIGHT, ROC_THROW, ROC_TIRES, ROCK_KEEL, boltAt, carryAt, chestOpen, flyManoeuvre, followCourse,
  islandGrabAt, landingIndex, lanternsShut, nightHold, pressSeconds, riseHeight, rocHarm, rockGlow, rockAt, spanLandingIndex, rockFallSeconds, rocAnchor, rocPose, wingFlap,
  type CarryState, type Course, type Manoeuvre, type RocPose,
} from './stormRocMotion.hot'
import { RUN_SECONDS } from '@/levels/pacing'
import type { ArcTable } from '@/track/arcLength'
import { fallDrop } from './bossAim.hot'

const times = (from: number, to: number, step = 0.05) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step)
const pose = (): RocPose => ({ dy: 0, pitch: 0, roll: 0, yaw: 0, flap: 0, fold: 0, drop: 0 })
const flight = (): Manoeuvre => ({ move: 'hang', u: 0, dir: 1, lantern: 1, missed: false })
const level = (): Course => ({ x: 0, y: 0, ahead: ROC.ahead, roll: 0, yaw: 0, pitch: 0, gem: 0 })
const GEM = ROC_LAYOUT.wingGem[0]
/** Half extents of the view at distance 1: a 16:9 desktop at 80 degrees, and an upright phone at 100. */
const VIEWS = [{ name: 'desktop', w: 1.49, h: 0.84 }, { name: 'upright phone', w: 0.55, h: 1.19 }]
/** Under the camera, the cloud sea's top; the camera ahead of it looking along -z. */
const CLOUDS = () => -260
const CAM = new THREE.Vector3(0, 120, 0)
const NORTH = { x: 0, z: -1 }

describe('the Storm Roc spec', () => {
  it('its two wing-joint gems first (60 each), then its chest gem; 400 for bringing it down', () => {
    let state = createBossState(STORM_ROC)
    expect(exposedWeakPoints(state).map((w) => w.id).sort()).toEqual(['wing-gem-l', 'wing-gem-r'])
    for (const w of STORM_ROC.weakPoints.filter((w) => w.phase === 0)) for (let i = 0; i < w.hp; i++) state = applyHit(state, w.id)
    expect(currentPhase(state)).toBe(1)
    expect(exposedWeakPoints(state).map((w) => w.id)).toEqual(['chest-gem'])
    expect(bossMaxScore(STORM_ROC)).toBe(60 + 60 + 400)
  })

  it('its storm lanterns hang on its wing sails, mirrored, on the line its sails shudder about, and its core in its middle', () => {
    const [r, l, chest] = STORM_ROC.weakPoints
    expect(l.offset[0]).toBe(-r.offset[0])
    expect(r.offset[0]).toBeGreaterThan(ROC_LAYOUT.shoulder[0] + 100)
    expect(r.offset[0]).toBeLessThan(ROC_LAYOUT.shoulder[0] + ROC_LAYOUT.wingTip[0] - 100)
    expect(r.offset[1]).toBe(ROC_LAYOUT.shoulder[1])
    expect(chest.offset[0]).toBe(0)
    expect(chest.offset[2]).toBeGreaterThan(r.offset[2])
  })

  it('its core falls to one hit a second with two seconds to spare, at its full hits to three a second (#3359)', () => {
    const arrives = 40.1
    const coreOpen = 8.8
    const core = STORM_ROC.weakPoints[2].hp
    const beaten = (every: number, from: number) => {
      let age = from
      for (let hp = core - rocHarm(age); hp > 0; hp -= rocHarm(age)) age += every
      return age
    }
    const aShotLostToTheRock = 1
    expect(arrives + beaten(1, coreOpen + aShotLostToTheRock)).toBeLessThan(RUN_SECONDS - 2)
    expect(beaten(1 / 3, coreOpen)).toBeLessThan(ROC_TIRES.fromS)
  })
})

/** Flies `seconds` of its fight at 60 a second, breaking its lanterns at `rightAt` and `leftAt` s, and calls `see` each frame. */
function fly(seconds: number, rightAt: number, leftAt: number, see: (m: Manoeuvre, c: Course, age: number) => void) {
  const m = flight()
  const c = level()
  for (let i = 0; i <= seconds * 60; i++) {
    const age = i / 60
    flyManoeuvre(m, i ? 1 / 60 : 0, age < rightAt, age < leftAt)
    followCourse(c, m, age, GEM, 1 / 60, i === 0)
    see(m, c, age)
  }
}

describe('the Kite Fortress manoeuvres (#2361)', () => {
  const moves = (rightAt: number, leftAt: number) => {
    const seen: string[] = []
    fly(14, rightAt, leftAt, (m) => {
      const now = m.move === 'swoop' || m.move === 'hang' ? `${m.move} ${m.lantern > 0 ? 'r' : 'l'}` : m.move
      if (seen[seen.length - 1] !== now) seen.push(now)
    })
    return seen
  }

  it('is thrown wide once its lantern breaks, swoops back with the other lit, then climbs to carry', () => {
    expect(moves(2.5, 5)).toEqual(['hang r', 'gust', 'swoop l', 'carry'])
  })

  it('never waits for a slow player: the gusts come anyway, its lanterns taking turns, and the last one left stays the lit one', () => {
    expect(moves(99, 99).slice(0, 6)).toEqual(['hang r', 'gust', 'swoop l', 'gust', 'swoop r', 'gust'])
    expect(moves(1, 99).slice(0, 8)).toEqual(['hang r', 'gust', 'swoop l', 'gust', 'swoop l', 'gust', 'swoop l', 'gust'])
  })

  it('keeps a lantern lit through the gust it outlasted, until it breaks (#3275)', () => {
    const shutInGusts = (rightAt: number) => {
      const shut: boolean[] = []
      fly(4.2, rightAt, 99, (m, _, age) => {
        if (m.move === 'gust') shut.push(lanternsShut(m, age))
      })
      return shut
    }
    expect(shutInGusts(99)).not.toContain(true)
    expect(shutInGusts(2)).not.toContain(false)
    const late = shutInGusts(3.8)
    expect(late[0]).toBe(false)
    expect(late[late.length - 1]).toBe(true)
  })

  it('shuts its lanterns while it is out of the clouds\' reach of the view and in a gust, under a second each', () => {
    let shut = 0
    let longest = 0
    fly(20, 99, 99, (m, _, age) => {
      shut = lanternsShut(m, age) ? shut + 1 / 60 : 0
      longest = Math.max(longest, shut)
    })
    expect(longest).toBeLessThan(1)
    expect(GUST[GUST.length - 1][0]).toBeGreaterThan(0.6)
  })

  it('shudders its sails hard in a gust and flexes them gently on the wind', () => {
    let hard = 0
    let gentle = 0
    fly(20, 99, 99, (m, _, age) => {
      const flap = Math.abs(wingFlap(age, m))
      if (m.move === 'gust') hard = Math.max(hard, flap)
      else gentle = Math.max(gentle, flap)
    })
    expect(hard).toBeGreaterThan(0.9 * BEAT_SWING)
    expect(gentle).toBeLessThan(0.25)
  })

  it.each(VIEWS)('keeps the lit lantern in the middle of the view, whole swoop and all: $name', ({ w, h }) => {
    const out = new THREE.Vector3()
    let central = 0
    let lit = 0
    fly(20, 99, 99, (m, c, age) => {
      if (age < ROC.riseSeconds || lanternsShut(m, age)) return
      rocAnchor(out, CAM, NORTH, c, w, h, () => -1e4)
      const ahead = -out.z
      const x = (out.x + m.lantern * GEM * Math.cos(c.roll) * Math.cos(c.yaw)) / (ahead * w)
      const y = (out.y - CAM.y + m.lantern * GEM * Math.sin(c.roll)) / (ahead * h)
      lit++
      if (Math.max(Math.abs(x), Math.abs(y)) < 0.6) central++
    })
    expect(central / lit).toBeGreaterThan(0.9)
  })

  it.each(VIEWS)('stands whole in the view in each gust, wing tip to wing tip: $name', ({ w, h }) => {
    const out = new THREE.Vector3()
    const tip = ROC_LAYOUT.shoulder[0] + ROC_LAYOUT.wingTip[0]
    let whole = false
    const gusts: boolean[] = []
    fly(20, 99, 99, (m, c) => {
      if (m.move !== 'gust') {
        if (whole) gusts.push(true)
        whole = false
        return
      }
      rocAnchor(out, CAM, NORTH, c, w, h, () => -1e4)
      const x = (Math.abs(out.x) + tip * Math.cos(c.roll) * Math.cos(c.yaw)) / (-out.z * w)
      const y = (Math.abs(out.y - CAM.y) + tip * Math.abs(Math.sin(c.roll))) / (-out.z * h)
      if (x < 1 && y < 1) whole = true
    })
    expect(gusts.length).toBeGreaterThanOrEqual(4)
  })
})

describe('the Storm Roc motion', () => {
  it('rises out of the cloud sea ahead: under it at its arrival, at its anchor once risen', () => {
    const out = new THREE.Vector3()
    const c = level()
    followCourse(c, flight(), 0, GEM, 0, true)
    rocAnchor(out, CAM, NORTH, c, VIEWS[0].w, VIEWS[0].h, CLOUDS)
    expect(out.y + riseHeight(0)).toBeLessThan(CLOUDS())
    expect(riseHeight(ROC.riseSeconds)).toBeCloseTo(0)
  })

  it('leans no further than a kite on its edge, never jumps, and holds its sails high as it rises', () => {
    const p = pose()
    let prev = HANG[0][4]
    fly(20, 3, 6, (m, c, age) => {
      rocPose(p, age, c, m, -1)
      expect(Math.abs(p.roll)).toBeLessThan(1)
      expect(Math.abs(p.roll - prev)).toBeLessThan(0.1)
      prev = p.roll
    })
    expect(rocPose(p, 0, level(), flight(), -1).flap).toBeGreaterThan(0.6)
    expect(p.fold).toBe(0)
    expect(rocPose(p, 30, level(), flight(), ROC_FALL.foldS).fold).toBeCloseTo(ROC_FALL.fold)
  })

  it('tumbles through the cloud sea well before it leaves', () => {
    const p = pose()
    rocPose(p, 30, level(), flight(), ROC_FALL.exitSeconds - 0.5)
    // From a little over the rider's height, down past the cloud sea's top.
    expect(CAM.y + ROC.ahead * HANG[0][2] - p.drop).toBeLessThan(CLOUDS() - 300)
    expect(p.drop).toBe(fallDrop(ROC_FALL.exitSeconds - 0.5, ROC_FALL.gravity))
  })

  it('throws ball lightning that passes beside the camera, from its beak to there', () => {
    const from = new THREE.Vector3(0, 300, -600)
    const to = new THREE.Vector3(ROC_THROW.side, 100, 0)
    const out = new THREE.Vector3()
    expect(boltAt(out, from, to, 0, 1).distanceTo(from)).toBeLessThan(1e-6)
    expect(boltAt(out, from, to, 1, 1).distanceTo(to)).toBeLessThan(1e-3)
    for (const s of times(0, 1, 0.02)) expect(boltAt(out, from, to, s, 1).distanceTo(new THREE.Vector3().lerpVectors(from, to, s))).toBeLessThanOrEqual(ROC_THROW.wobble * Math.SQRT2 + 1e-6)
  })
})

/** A straight track north along -z from the origin, `length` long: its first half, then back south 200 to the east. */
function hairpin(length: number, n = 1000): ArcTable {
  const t = new Float64Array(n + 1)
  const sArr = new Float64Array(n + 1)
  const x = new Float64Array(n + 1)
  const y = new Float64Array(n + 1)
  const z = new Float64Array(n + 1)
  for (let i = 0; i <= n; i++) {
    const d = (i / n) * length
    t[i] = i / n
    sArr[i] = d
    const half = length / 2
    x[i] = d < half ? 0 : 200
    z[i] = d < half ? -d : -(length - d)
  }
  return { count: n + 1, t, s: sArr, x, y, z, length }
}

describe('the Storm Roc carries rocks (#1402)', () => {
  const carry = (): CarryState => ({ stage: 'none', k: 0, n: 0 })
  const { lead, grabS, holdS, period } = ROC_CARRY

  it('carries nothing in its wings\' phase, then grabs, holds and drops a rock every period from the wings\' fall', () => {
    const c = carry()
    expect(carryAt(c, -1).stage).toBe('none')
    expect(carryAt(c, lead / 2).stage).toBe('none')
    expect(carryAt(c, lead + 0.1).stage).toBe('grab')
    expect(carryAt(c, lead + grabS + 0.1).stage).toBe('hold')
    expect(carryAt(c, lead + grabS + holdS + 0.1).stage).toBe('after')
    expect(carryAt(c, lead + period + 0.1)).toEqual({ stage: 'grab', k: expect.closeTo(0.1 / grabS, 6), n: 1 })
  })

  it('opens its chest gem most of each carry even when every rock falls its whole gap, shut only while one is out', () => {
    const c = carry()
    const ts = times(lead, lead + 4 * period, 0.01)
    const open = ts.filter((t) => chestOpen(carryAt(c, t), true)).length / ts.length
    expect(open).toBeGreaterThan(0.7)
    expect(chestOpen(carryAt(c, lead + grabS + holdS + 0.1), true)).toBe(false)
    expect(chestOpen(carryAt(c, lead + grabS + holdS + 0.1), false)).toBe(true)
    expect(chestOpen(carryAt(c, lead + grabS + holdS + 0.1), true, false, true)).toBe(true)
    expect(chestOpen(carryAt(c, lead / 2), false)).toBe(false)
    expect(period - grabS - holdS).toBeGreaterThan(rockFallSeconds(200))
  })

  it('by night shuts its core behind the rock it holds, and shows it once the rock is broken (#2952)', () => {
    const c = carry()
    const holding = lead + grabS + 0.1
    expect(chestOpen(carryAt(c, lead + grabS / 2), true, true)).toBe(true)
    expect(chestOpen(carryAt(c, holding), true, true)).toBe(false)
    expect(chestOpen(carryAt(c, holding), false, true)).toBe(true)
    expect(chestOpen(carryAt(c, holding), true)).toBe(true)
    for (const t of times(lead, lead + period)) expect(chestOpen(carryAt(c, t), false, true)).toBe(true)
  })

  it('by night, pressing the car, hangs a smaller rock over its open core, out of the shots at it (#3073)', () => {
    expect(chestOpen(carryAt(carry(), lead + grabS + 0.1), true, true, true)).toBe(true)
    const hold = { radius: 0, front: 0, over: 0 }
    nightHold(hold, 0, 250)
    expect(hold).toEqual({ radius: ROC_CARRY.rockRadius, front: ROC_NIGHT.front, over: 0 })
    for (const distance of [250, 500, 1100]) {
      nightHold(hold, 1, distance)
      expect(hold.over, `${distance}`).toBeGreaterThan(hold.radius)
      expect(distance - hold.front, `${distance}`).toBeGreaterThan(2 * hold.radius)
    }
  })

  it('dims the held rock near the car, where its glow would drown its facets (#3073)', () => {
    expect(rockGlow(150)).toBeLessThan(0.1)
    expect(rockGlow(550)).toBe(1)
  })

  it('lands every dropped rock before the next grab, however far it falls (one rock serves the carry)', () => {
    const gap = period - grabS - holdS
    // The rider looking up, or the rails dipping ahead, can put the drop far above its landing.
    const longest = Math.max(...[0, 100, 290, 420, 800, 2000, 1e5].map(rockFallSeconds))
    expect(longest).toBeLessThan(gap)
    expect(rockFallSeconds(0)).toBeGreaterThan(0)
  })

  it('climbs through the grab and hangs belly-on with the rock', () => {
    expect(CARRY[CARRY.length - 1][0]).toBe(period)
    expect(Math.min(...CARRY.filter((k) => k[0] >= grabS && k[0] <= grabS + holdS).map((k) => -k[6]))).toBeGreaterThan(0.6)
  })

  it.each(VIEWS)('presses the car once the fight runs long, near then far in each carry, its core in the middle of the view (#3054): $name', ({ w, h }) => {
    const out = new THREE.Vector3()
    const passes: { near: number; far: number }[] = []
    let from = -1
    const beginnerBreaksBoth = 9.8
    fly(beginnerBreaksBoth + lead + 3 * period, 3, beginnerBreaksBoth, (m, c, age) => {
      if (pressSeconds(m, age) < ROC.courseTau) return
      const n = carryAt(carry(), m.u).n
      if (n !== from) passes.push({ near: 0, far: 0 })
      from = n
      const pass = passes[passes.length - 1]
      if (c.ahead < 400) pass.near += 1 / 60
      if (c.ahead > 850) pass.far += 1 / 60
      rocAnchor(out, CAM, NORTH, c, w, h, () => -1e4)
      expect(Math.max(Math.abs(out.x) / (-out.z * w), Math.abs(out.y - CAM.y) / (-out.z * h))).toBeLessThan(0.6)
    })
    for (const { near, far } of passes.slice(0, 3)) {
      expect(near).toBeGreaterThan(1.5)
      expect(far).toBeGreaterThan(1.2)
    }
  })

  it('presses from its first carry when its lanterns held out, and keeps its distance until `PRESS_AT_S` when they fell in time (#3275)', () => {
    const firstPress = (rightAt: number, leftAt: number) => {
      let at = Infinity
      fly(14, rightAt, leftAt, (m, c, age) => {
        if (pressSeconds(m, age) >= 0) at = Math.min(at, age)
        else if (m.move === 'carry') expect(c.ahead).toBeGreaterThan(700)
      })
      return at
    }
    expect(firstPress(2.5, 5.5)).toBeCloseTo(PRESS_AT_S, 1)
    expect(firstPress(5.5, PRESS_LATE_S + 1)).toBeCloseTo(PRESS_LATE_S + 1, 1)
  })

  it.each(VIEWS)('lets each rock go high over rails level with the camera, in the view, for a fall of ~0.9 s or more: $name', ({ w, h }) => {
    const out = new THREE.Vector3()
    const talon = new THREE.Vector3()
    const lean = new THREE.Euler(0, 0, 0, 'YXZ')
    const p = pose()
    const c = carry()
    const falls: number[] = []
    let held = false
    fly(6 + 3 * period, 3, 6, (m, course, age) => {
      const holding = carryAt(c, m.move === 'carry' ? m.u : -1).stage === 'hold'
      if (held && !holding) {
        rocPose(p, age, course, m, -1)
        rocAnchor(out, CAM, NORTH, course, w, h, () => -1e4)
        expect(Math.abs(out.y - CAM.y) / (-out.z * h)).toBeLessThan(0.6)
        talon.fromArray(ROC_CARRY.talon).applyEuler(lean.set(p.pitch, p.yaw, p.roll)).add(out)
        falls.push(rockFallSeconds(talon.y + p.dy - CAM.y - ROCK_KEEL))
      }
      held = holding
    })
    expect(falls.length).toBeGreaterThanOrEqual(2)
    expect(Math.min(...falls)).toBeGreaterThanOrEqual(0.9)
  })

  it('drops the rock to land on the rails it hovers over, falling faster as it goes', () => {
    const from = new THREE.Vector3(30, 400, -700)
    const to = new THREE.Vector3(0, 80, -720)
    const out = new THREE.Vector3()
    expect(rockAt(out, from, to, 0).distanceTo(from)).toBeLessThan(1e-9)
    expect(rockAt(out, from, to, 1).distanceTo(to)).toBeLessThan(1e-9)
    const firstHalf = from.y - rockAt(out, from, to, 0.5).y
    expect(firstHalf).toBeLessThan((from.y - to.y) / 2)
    expect(rockFallSeconds(ROC_CARRY.gravity / 2)).toBeCloseTo(1, 6)
  })

  it('lands on the track ahead of the car, never on a stretch of the loop behind it', () => {
    const track = hairpin(4000)
    // The car 500 along, the rock over the track 700 further on.
    const car = 125
    const i = landingIndex(track, car, 10, -1200)
    expect(track.z[i]).toBeCloseTo(-1200, -1)
    expect(track.x[i]).toBe(0)
    // Over the return leg (x 200) but the outbound leg is the one ahead within reach.
    const j = landingIndex(track, car, 190, -800)
    expect(j).toBeGreaterThanOrEqual(car)
    expect(track.s[j] - track.s[car]).toBeLessThanOrEqual(ROC_CARRY.reach + 4)
  })

  it('flies a carried island from its place on the skyline up into its claws through the grab (#1531)', () => {
    const isle = { x: -488, top: -112, z: 1068 }
    const talon = new THREE.Vector3(200, 600, 900)
    const at = (k: number) => islandGrabAt(new THREE.Vector3(), isle, talon, k)
    expect(at(0).toArray()).toEqual([isle.x, isle.top, isle.z])
    expect(at(1).toArray()).toEqual(talon.toArray())
    expect(at(0.5).y).toBeGreaterThan(isle.top)
    expect(at(0.5).y).toBeLessThan(talon.y)
    // In place: the talon point is its own output
    const out = talon.clone()
    expect(islandGrabAt(out, isle, out, 1).toArray()).toEqual(talon.toArray())
  })
})

describe("the Storm Roc's aim at the breakable spans (#1498)", () => {
  const track = hairpin(4000)
  const car = 125
  const here = track.s[car]
  const span = (from: number, to: number, broken = false) => ({ from: (here + from) / track.length, to: (here + to) / track.length, broken })

  it("drops on the middle of the first whole span far enough ahead to break before the car's there", () => {
    // The first is behind the car and the second too close (under `spanLead`): the third, at its middle.
    const spans = [span(-300, -200), span(100, 200), span(400, 520), span(900, 1000)]
    expect(track.s[spanLandingIndex(track, car, spans)] - here).toBeCloseTo(460, -1)
    // Once that one is broken, the next whole one.
    spans[2].broken = true
    expect(track.s[spanLandingIndex(track, car, spans)] - here).toBeCloseTo(950, -1)
  })

  it('aims at none out of reach, so the rock falls on the rails it hovers over', () => {
    expect(spanLandingIndex(track, car, [span(ROC_CARRY.reach + 10, ROC_CARRY.reach + 100)])).toBe(-1)
    expect(spanLandingIndex(track, car, [])).toBe(-1)
  })
})
