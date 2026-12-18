import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { applyHit, bossMaxScore, createBossState, currentPhase, exposedWeakPoints } from './bossModel'
import { ROC_LAYOUT, STORM_ROC } from './bossSpecs'
import {
  BEAT_SWING, ROC, ROC_BEAT, ROC_CARRY, ROC_DIVE, ROC_FALL, ROC_THROW, ROCK_KEEL, boltAt, carryAt, carryHover, chestOpen, carryLift, diveAt, gemsShut,
  islandGrabAt, landingIndex, riseHeight, rockAt, spanLandingIndex, rockFallSeconds, rocAnchor, rocPose, wingFlap, type CarryState, type DiveState, type RocPose,
} from './stormRocMotion.hot'
import type { ArcTable } from '@/track/arcLength'
import { fallDrop } from './bossAim.hot'

const times = (from: number, to: number, step = 0.05) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step)
const pose = (): RocPose => ({ dy: 0, pitch: 0, roll: 0, yaw: 0, flap: 0, fold: 0, drop: 0 })
const dive = (): DiveState => ({ k: 0, tell: false, diving: false })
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
})

describe('the Storm Roc fights back (#1059)', () => {
  it('shuts its gems while its wings beat and opens them in its glides, open from its rise', () => {
    expect(gemsShut(0)).toBe(false)
    expect(gemsShut(ROC_BEAT.openS + 0.01)).toBe(true)
    expect(gemsShut(ROC_BEAT.period + 0.01)).toBe(false)
    const shut = times(0, 20).filter(gemsShut).length / times(0, 20).length
    // Open enough of the fight for level 9's `bossFramedShare` floor (budgets.json), with the dive's frames to spare.
    expect(shut).toBeLessThan(0.17)
  })

  it('beats its wings hard while they are shut and flexes them gently in a glide', () => {
    const beating = times(0, 20, 0.01).filter(gemsShut).map((t) => Math.abs(wingFlap(t)))
    const gliding = times(0, 20, 0.01).filter((t) => !gemsShut(t)).map((t) => Math.abs(wingFlap(t)))
    expect(Math.max(...beating)).toBeGreaterThan(0.9 * BEAT_SWING)
    expect(Math.max(...gliding)).toBeLessThan(0.25)
  })
})

describe('the Storm Roc motion', () => {
  it('rises out of the cloud sea ahead: under it at its arrival, at its anchor once risen', () => {
    const out = new THREE.Vector3()
    rocAnchor(out, CAM, NORTH, 0, 0, CLOUDS)
    expect(out.y + riseHeight(0)).toBeLessThan(CLOUDS())
    expect(riseHeight(ROC.riseSeconds)).toBeCloseTo(0)
  })

  it('circles ahead of the rider, in front and across the frame, never nearer than its dive', () => {
    const out = new THREE.Vector3()
    const d = dive()
    for (const t of times(0, 25)) {
      diveAt(d, t)
      rocAnchor(out, CAM, NORTH, t, d.k, CLOUDS)
      const ahead = -(out.z - CAM.z)
      expect(ahead).toBeGreaterThanOrEqual(ROC_DIVE.near - 1e-6)
      expect(Math.abs(out.x) / ahead).toBeLessThan(0.45)
      expect(out.y).toBeGreaterThan(CAM.y)
    }
  })

  it('dives at the car after its tell and climbs back: in to `near` at the bottom, at its circle between dives', () => {
    const d = dive()
    const { first, tellS, diveS, climbS, period } = ROC_DIVE
    expect(diveAt(d, first - 0.1).k).toBe(0)
    expect(diveAt(d, first + 0.1).tell).toBe(true)
    expect(diveAt(d, first + tellS + diveS * 0.5).diving).toBe(true)
    expect(diveAt(d, first + tellS + diveS).k).toBeCloseTo(1, 5)
    expect(diveAt(d, first + tellS + diveS + climbS + 0.1).k).toBe(0)
    expect(diveAt(d, first + period + 0.1).tell).toBe(true)
    const out = new THREE.Vector3()
    rocAnchor(out, CAM, NORTH, first + tellS + diveS, 1, CLOUDS)
    expect(-out.z).toBeCloseTo(ROC_DIVE.near)
  })

  it('glides beak to the rider within a gentle bank, its wings held high as it rises and swept back in its dive', () => {
    const p = pose()
    const d = dive()
    for (const t of times(ROC.riseSeconds, 20)) {
      rocPose(p, t, diveAt(d, t), -1)
      expect(Math.abs(p.roll)).toBeLessThanOrEqual(ROC.bank + 1e-9)
      expect(Math.abs(p.yaw)).toBeLessThan(0.5)
      expect(Math.abs(p.pitch)).toBeLessThan(0.6)
    }
    expect(rocPose(p, 0, dive(), -1).flap).toBeGreaterThan(0.6)
    const bottom = ROC_DIVE.first + ROC_DIVE.tellS + ROC_DIVE.diveS
    expect(rocPose(p, bottom, diveAt(d, bottom), -1).fold).toBe(0)
    expect(rocPose(p, 30, dive(), ROC_FALL.foldS).fold).toBeCloseTo(ROC_FALL.fold)
  })

  it('tumbles back through the cloud sea before it leaves', () => {
    const p = pose()
    rocPose(p, 30, dive(), ROC_FALL.exitSeconds - 0.5)
    // From a little over the rider's height, down past the cloud sea's top and under it.
    expect(CAM.y + ROC.above - fallDrop(ROC_FALL.exitSeconds - 0.5, ROC_FALL.gravity)).toBeLessThan(CLOUDS() - ROC_FALL.under)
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

  it('opens its chest gem while a rock is in its talons, most of each carry, so the fight stays framed', () => {
    const c = carry()
    const ts = times(lead, lead + 4 * period, 0.01)
    const open = ts.filter((t) => chestOpen(carryAt(c, t))).length / ts.length
    // Over the pacing gate's 90% shootable share once the falling rock fills the rest (#1499: hold alone left 11% no target).
    expect(open).toBeGreaterThan(0.7)
    expect(chestOpen(carryAt(c, lead + grabS + holdS + 0.1))).toBe(false)
    // The rock falls (shootable) between a hold and the next grab, with time to land.
    expect(period - grabS - holdS).toBeGreaterThan(rockFallSeconds(200))
  })

  it('lands every dropped rock before the next grab, however far it falls (one rock serves the carry)', () => {
    const gap = period - grabS - holdS
    // The rider looking up, or the rails dipping ahead, can put the drop far above its landing.
    const longest = Math.max(...[0, 100, 290, 420, 800, 2000, 1e5].map(rockFallSeconds))
    expect(longest).toBeLessThan(gap)
    expect(rockFallSeconds(0)).toBeGreaterThan(0)
  })

  it('hovers straight ahead on the rider\'s heading while it holds the rock, climbing, and eases back after the drop', () => {
    const c = carry()
    const out = new THREE.Vector3()
    for (const t of times(lead + grabS, lead + grabS + holdS - 0.01, 0.1)) {
      carryAt(c, t)
      expect(carryHover(c)).toBe(1)
      rocAnchor(out, CAM, NORTH, t + 3, 0, CLOUDS, 0, carryHover(c))
      expect(Math.abs(out.x)).toBeLessThan(1e-6)
      expect(out.z).toBeLessThanOrEqual(-ROC.ahead + ROC.depth)
    }
    expect(carryLift(carryAt(c, lead + grabS + holdS - 0.01))).toBeCloseTo(ROC_CARRY.climb, 0)
    expect(carryLift(carryAt(c, lead + period - 0.001))).toBeCloseTo(0, 0)
    expect(carryHover(carryAt(c, lead + period - 0.001))).toBeCloseTo(0, 2)
    // No jump at its stage changes.
    let prev = carryLift(carryAt(c, 0))
    for (const t of times(0, lead + 2 * period, 0.01)) {
      const lift = carryLift(carryAt(c, t))
      expect(Math.abs(lift - prev)).toBeLessThan(5)
      prev = lift
    }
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

  it('the dropped rock starts well above the rail it lands on', () => {
    const drop = ROC.above + ROC_CARRY.climb + ROC_CARRY.talon[1] - ROCK_KEEL
    expect(drop).toBeGreaterThan(120)
    expect(rockFallSeconds(drop)).toBeGreaterThan(0.9)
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
