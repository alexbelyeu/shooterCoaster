import { describe, expect, it } from 'vitest'
import { applyHit, createBossState, currentPhase, exposedWeakPoints, hpFraction, setRetracted } from './bossModel'
import { MAGMA_TITAN } from './bossSpecs'
import { inWindow, windowAmount } from './bossCycle.hot'
import { TITAN_BODY } from './bossBodies'
import { SURGE, rideDepth } from './titanSurge.hot'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { getTrackDimensions } from '@/track/trackDimensions'
import { shippedLevel } from '@/levels/shippedLevels'
import { OVERFLOW } from '@/levels/environments/biomes/volcanic/overflow'
import { createHeightFunction, createTerrainSurface, getTerrainMeshSize, sampleTrackPath } from '@/utils/terrainNoise'
import {
  TITAN_BEAT, TITAN_DEFEAT, TITAN_OPEN_GLOW, TITAN_NEAR_PERCH, TITAN_PERCH, TITAN_PHONE_FIRST_PERCH, TITAN_PHONE_PERCH, TITAN_PHONE_PLUNGE, TITAN_PLUNGE, TITAN_RISE, TITAN_WADE, crackGlow, defeatHeat, defeatSink, openPulse,
  poundAmount, poundBetween, riseOffset, titanShut, wadeStep,
} from './titanMotion.hot'

const ids = (state: ReturnType<typeof createBossState>) => exposedWeakPoints(state).map((w) => w.id)
const hpOf = (id: string) => MAGMA_TITAN.weakPoints.find((w) => w.id === id)!.hp
const hitDown = (state: ReturnType<typeof createBossState>, id: string) => {
  for (let i = hpOf(id); i > 0; i--) state = applyHit(state, id)
  return state
}

describe('Magma Titan phases', () => {
  it('vents and the heart first (the heart only while open), then the crown', () => {
    let s = createBossState(MAGMA_TITAN)
    expect(ids(s)).toEqual(['vent-l', 'vent-r', 'heart'])
    s = setRetracted(s, 'heart', true)
    expect(ids(s)).toEqual(['vent-l', 'vent-r'])
    s = hitDown(hitDown(s, 'vent-l'), 'vent-r')
    // Its vents gone, the shut heart still holds the first phase.
    expect(currentPhase(s)).toBe(0)
    expect(ids(s)).toEqual([])
    s = hitDown(setRetracted(s, 'heart', false), 'heart')
    expect(ids(s)).toEqual(['crown'])
    s = hitDown(s, 'crown')
    expect(currentPhase(s)).toBe(-1)
  })

  it('shuts on the beat (#1059): the vents while the parted chest shows the heart, never with nothing open', () => {
    const { first, period, poundS } = TITAN_BEAT
    for (let t = first; t < first + 2 * period; t += 0.05) {
      const open = inWindow(TITAN_BEAT, t)
      const parted = open && (t - first) % period >= poundS
      expect(titanShut('heart', t, true, true)).toBe(!open)
      expect(titanShut('vent-l', t, true, true)).toBe(parted)
      expect(titanShut('vent-r', t, true, true)).toBe(parted)
      // Both vents out, the heart stays bared between beats (#3367).
      expect(titanShut('heart', t, true, false)).toBe(false)
      // Its heart out, the vents stay open.
      expect(titanShut('vent-l', t, false, true)).toBe(false)
      expect(titanShut('crown', t, false, false)).toBe(false)
    }
  })

  it('the finale is worth its vents, heart and a 500 reward', () => {
    expect(MAGMA_TITAN.reward).toBe(500)
    expect(MAGMA_TITAN.weakPoints.reduce((n, w) => n + w.score, 0)).toBe(180)
  })
})

describe('the heart beat', () => {
  const { first, period, openS, poundS } = TITAN_BEAT

  it('opens at least once in any ~5 s and for a good share of the fight', () => {
    let open = 0
    let longestShut = 0
    let shut = 0
    for (let t = first; t < first + 20; t += 0.05) {
      if (inWindow(TITAN_BEAT, t)) {
        open += 0.05
        shut = 0
      } else longestShut = Math.max(longestShut, (shut += 0.05))
    }
    expect(longestShut).toBeLessThanOrEqual(period - openS + 0.06)
    expect(open / 20).toBeGreaterThan(0.35)
  })

  it('pounds twice at the start of each window', () => {
    expect(poundAmount(first + poundS / 4)).toBeCloseTo(1)
    expect(poundAmount(first + poundS + 0.1)).toBe(0)
    let impacts = 0
    for (let t = 0; t < first + period; t += 1 / 60) if (poundBetween(t, t + 1 / 60)) impacts++
    expect(impacts).toBe(2)
  })
})

describe('crack glow', () => {
  it('dull at full hp, yellow-hot at 10% and below, rising with every hit', () => {
    expect(crackGlow(1)).toBe(0)
    expect(crackGlow(0.1)).toBe(1)
    expect(crackGlow(0)).toBe(1)
    let s = createBossState(MAGMA_TITAN)
    let last = crackGlow(hpFraction(s))
    // Every hit while above the 10% where it saturates.
    const hits = MAGMA_TITAN.weakPoints.flatMap((w) => Array<string>(w.hp).fill(w.id))
    for (const id of hits) {
      if (hpFraction(s) <= 0.1) break
      s = applyHit(s, id)
      const glow = crackGlow(hpFraction(s))
      if (hpFraction(s) > 0.1) expect(glow).toBeGreaterThan(last)
      last = glow
    }
    expect(last).toBe(1)
  })

  it('an open weak point pulses between its bounds, always hotter than the body (#1750)', () => {
    const { min, max, hz } = TITAN_OPEN_GLOW
    expect(min).toBeGreaterThan(1)
    expect(openPulse(0)).toBeCloseTo(min)
    expect(openPulse(0.5 / hz)).toBeCloseTo(max)
    for (let t = 0; t < 3; t += 0.07) {
      expect(openPulse(t)).toBeGreaterThanOrEqual(min - 1e-9)
      expect(openPulse(t)).toBeLessThanOrEqual(max + 1e-9)
    }
  })

  it('goes black on defeat, flashes once, then stays dark', () => {
    expect(defeatHeat(-1)).toBe(1)
    expect(defeatHeat(TITAN_DEFEAT.darkS - 0.01)).toBeLessThan(0.05)
    expect(defeatHeat(TITAN_DEFEAT.darkS + TITAN_DEFEAT.flashS / 2)).toBeGreaterThan(2)
    expect(defeatHeat(TITAN_DEFEAT.darkS + TITAN_DEFEAT.flashS + 0.1)).toBe(0)
  })
})

describe('rise, sink and wade', () => {
  it('climbs out of the lava to its wading depth, and sinks after its break', () => {
    expect(riseOffset(0)).toBe(-TITAN_RISE.depth)
    expect(riseOffset(TITAN_RISE.riseS)).toBeCloseTo(0)
    expect(riseOffset(TITAN_RISE.resurfaceS, TITAN_RISE.resurfaceS)).toBeCloseTo(0)
    expect(TITAN_RISE.resurfaceS).toBeLessThan(TITAN_RISE.riseS)
    expect(defeatSink(-1)).toBe(0)
    expect(defeatSink(TITAN_DEFEAT.darkS)).toBeCloseTo(0)
    expect(defeatSink(10)).toBe(-TITAN_DEFEAT.sinkDepth)
  })

  it('steps towards where it is bound and stops there', () => {
    const p = { x: 0, z: 0 }
    wadeStep(p, { x: 1000, z: 0 }, 400)
    expect(p).toEqual({ x: 400, z: 0 })
    wadeStep(p, { x: 1000, z: 0 }, 700)
    expect(p).toEqual({ x: 1000, z: 0 })
  })
})

describe('the plunge (#2511)', () => {
  const upAt = TITAN_PLUNGE.first + TITAN_PLUNGE.downS + TITAN_RISE.resurfaceS

  it('goes under as his chest shuts and is up again before the next beat and the surge', () => {
    expect(inWindow(TITAN_BEAT, TITAN_PLUNGE.first - 0.01)).toBe(true)
    expect(inWindow(TITAN_BEAT, TITAN_PLUNGE.first + 0.01)).toBe(false)
    expect(upAt).toBeLessThan(TITAN_BEAT.first + TITAN_BEAT.period)
    expect(upAt).toBeLessThan(SURGE.latestS)
  })

  it('throws one wall a fight, which stands while he is under and is down as he stands again', () => {
    expect(windowAmount(TITAN_PLUNGE, TITAN_PLUNGE.first)).toBe(0)
    expect(windowAmount(TITAN_PLUNGE, TITAN_PLUNGE.first + TITAN_PLUNGE.downS)).toBe(1)
    expect(windowAmount(TITAN_PLUNGE, upAt + 0.7)).toBe(0)
    for (let t = upAt + 0.7; t < 25; t += 0.1) expect(windowAmount(TITAN_PLUNGE, t)).toBe(0)
  })

  it('on an upright phone its wall goes up behind him, higher than him, and is down before he opens his chest (#3273)', () => {
    const [phone] = TITAN_PHONE_PERCH.slots
    // The lip curls over `SURGE.crest` in front of the wall's middle.
    expect(TITAN_PHONE_PLUNGE.ahead - SURGE.crest).toBeGreaterThan(phone[0])
    expect(TITAN_PHONE_PLUNGE.crest / TITAN_PHONE_PLUNGE.ahead).toBeGreaterThan(TITAN_WADE.crownSlope)
    expect(windowAmount(TITAN_PHONE_PLUNGE, TITAN_BEAT.first + TITAN_BEAT.period)).toBe(0)
  })

  it('climbs out nearer the car, his heart still over the lake; further off on an upright phone', () => {
    const eyeOverLake = 25
    const [near] = TITAN_NEAR_PERCH.slots
    const [phone] = TITAN_PHONE_PERCH.slots
    expect(near[0]).toBeLessThan(phone[0])
    expect(phone[0]).toBeLessThan(TITAN_PERCH.slots[0][0])
    // An upright phone meets him close, both vents in its frame, and he stands off after the wall: two pictures, not one (#3099).
    const [first] = TITAN_PHONE_FIRST_PERCH.slots
    const phoneHalfWidth = Math.tan((40 * Math.PI) / 180) * (390 / 844)
    expect(first[0]).toBeLessThan(0.75 * phone[0])
    expect((300 + Math.abs(first[1])) / first[0]).toBeLessThan(phoneHalfWidth)
    for (const slot of [near, phone]) {
      const depth = rideDepth(Math.hypot(...slot), eyeOverLake, { depth: TITAN_RISE.wadeDepth, crownSlope: TITAN_WADE.crownSlope })
      expect(TITAN_BODY.heart[1] - depth).toBeGreaterThan(0)
    }
  })
})

describe('his stand behind the backwards car (#2470)', () => {
  const level5 = shippedLevel('level5')
  const { track } = level5
  const curve = createTrackCurve(track)
  const table = buildArcTable(curve)
  const profile = rideProfile(table, rideModel(track, table), 62)
  const drawn = createTerrainSurface(createHeightFunction('volcanic', sampleTrackPath((t) => curve.getPointAt(t))), getTerrainMeshSize('volcanic'))
  const ground = (x: number, z: number) => Math.max(OVERFLOW.high, drawn(x, z))
  /** The rider's eye at a level second: the stretch runs due north, so the backwards car looks along +z and its right is -x. */
  const eyeAt = (second: number) => {
    const p = curve.getPointAt(profile[Math.round(second * 10)] / table.length)
    return { x: p.x, y: p.y + getTrackDimensions(track).eyeHeight, z: p.z }
  }

  it('grows from his climb to the surge, his heart never behind a hill', () => {
    const start = eyeAt(41)
    const [ahead, side] = TITAN_PERCH.slots[0]
    const pos = { x: start.x - side, z: start.z + ahead }
    let distance = ahead
    for (let second = 41; second < 48; second += 0.1) {
      const eye = eyeAt(second)
      wadeStep(pos, { x: eye.x - TITAN_WADE.side, z: eye.z + TITAN_WADE.ahead }, TITAN_WADE.speed * (1 - windowAmount(TITAN_BEAT, second - level5.boss!.at)) * 0.1)
      distance = Math.hypot(pos.x - eye.x, pos.z - eye.z)
      // He stands to pound his chest while the car rides on: never further off than he climbed out.
      expect(distance).toBeLessThan(ahead + 50)
      const base = ground(pos.x, pos.z)
      const heart = base - rideDepth(distance, eye.y - base, { depth: TITAN_RISE.wadeDepth, crownSlope: TITAN_WADE.crownSlope }) + TITAN_BODY.heart[1]
      for (let k = 0.05; k < 0.9; k += 0.05) {
        const sight = eye.y + (heart - eye.y) * k
        expect(ground(eye.x + (pos.x - eye.x) * k, eye.z + (pos.z - eye.z) * k), `${second.toFixed(1)} s, ${Math.round(distance * k)} ahead`).toBeLessThan(sight)
      }
    }
    expect(distance).toBeLessThan(ahead * 0.9)
  })
})
