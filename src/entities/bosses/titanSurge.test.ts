import { describe, expect, it } from 'vitest'
import { TITAN_BODY } from './bossBodies'
import {
  SURGE_NIGHT, crownCrusted, crownHeat,
  PROFILE_ROWS, SURGE, crustedGap, rideDepth, startSurge, surgeCrest, surgeDue, surgeHeat, surgeStep, wavePoint, type Surge,
} from './titanSurge.hot'

const fresh = (): Surge => {
  const s = { gap: 0, rearAt: 0, caught: 0 }
  startSurge(s, 10)
  return s
}

describe('the Titan\'s surge', () => {
  it('starts once the vents and heart are out, or at its latest whatever is left', () => {
    expect(surgeDue(4, false)).toBe(false)
    expect(surgeDue(4, true)).toBe(true)
    expect(surgeDue(SURGE.latestS, false)).toBe(true)
  })

  it('closes on the car at its set rate', () => {
    const s = fresh()
    expect(s.gap).toBe(SURGE.startGap)
    expect(surgeStep(s, 1, 0, 11)).toBe(false)
    expect(s.gap).toBeCloseTo(SURGE.startGap - SURGE.closeSpeed)
  })

  it('each hit knocks it back, never past its furthest', () => {
    const s = fresh()
    surgeStep(s, 0, 2, 10)
    expect(s.gap).toBe(SURGE.startGap + 2 * SURGE.pushBack)
    surgeStep(s, 0, 50, 10)
    expect(s.gap).toBe(SURGE.maxGap)
  })

  it('a player hitting him three times a second holds it off; one who stops is caught, and it rears again further back', () => {
    const s = fresh()
    for (let t = 0; t < 10; t += 1 / 3) expect(surgeStep(s, 1 / 3, 1, 10 + t)).toBe(false)
    const unshotS = SURGE.maxGap / SURGE.closeSpeed
    let caughtAt = -1
    for (let t = 0; t < unshotS + 1 && caughtAt < 0; t += 0.1) if (surgeStep(s, 0.1, 0, 20 + t)) caughtAt = 20 + t
    expect(caughtAt).toBeGreaterThan(20)
    expect(s.caught).toBe(1)
    expect(s.gap).toBe(SURGE.reformGap)
    expect(s.rearAt).toBe(caughtAt)
    expect(surgeCrest(0)).toBe(0)
    expect(surgeCrest(SURGE.riseS)).toBe(SURGE.crest)
  })

  it('his defeat carries the front on to a short way from the car and crusts it', () => {
    expect(crustedGap(900, 0)).toBe(900)
    expect(crustedGap(900, SURGE.crustS)).toBe(SURGE.crustGap)
    expect(crustedGap(100, SURGE.crustS)).toBe(100)
    expect(surgeHeat(-1)).toBe(1)
    expect(surgeHeat(SURGE.crustS)).toBe(0)
  })

  it('stands him out of the lake from the chest up, his crown in the rider\'s frame however near he comes', () => {
    // The eye is ~25 over the lake on level 5's backwards stretch; the frame's top is 40 degrees up (BASE_VERTICAL_FOV 80).
    const eyeOverLake = 25
    for (const gap of [100, SURGE.reformGap, SURGE.startGap, SURGE.maxGap]) {
      const distance = gap + SURGE.stand
      const depth = rideDepth(distance, eyeOverLake)
      const crownOverEye = TITAN_BODY.crown[1] - depth - eyeOverLake
      expect(crownOverEye).toBeGreaterThan(0)
      expect(crownOverEye / distance).toBeLessThanOrEqual(SURGE.crownSlope + 1e-9)
      if (gap >= SURGE.startGap) expect(TITAN_BODY.heart[1] - depth).toBeGreaterThan(eyeOverLake)
    }
    // The wave stands behind him: its lip never reaches his back.
    expect(SURGE.behind).toBeGreaterThan(SURGE.crest)
  })

  it('draws a wave that rears from the lake to its crest, its lip in front', () => {
    const p = { x: 0, y: 0, z: 0 }
    let top = -Infinity
    let front = -Infinity
    for (let row = 0; row < PROFILE_ROWS; row++) {
      wavePoint(p, 0, row, SURGE.crest, 0)
      top = Math.max(top, p.y)
      front = Math.max(front, p.z)
    }
    expect(top).toBeGreaterThan(0.95 * SURGE.crest)
    expect(top).toBeLessThanOrEqual(1.05 * SURGE.crest)
    expect(front).toBeCloseTo(SURGE.crest, -1)
    expect(wavePoint(p, 0, 0, SURGE.crest, 0).y).toBeLessThan(0)
    expect(wavePoint(p, 0, 0, 0, 3).y).toBeCloseTo(0)
    // Its ends trail behind and lower.
    const mid = wavePoint(p, 0, 3, SURGE.crest, 0).y
    expect(wavePoint(p, 1, 3, SURGE.crest, 0).y).toBeLessThan(mid)
    expect(wavePoint(p, 1, 0, SURGE.crest, 0).x).toBe(SURGE.width / 2)
  })
})

describe('his crown by night (#2952)', () => {
  const { letUpS, crustS, coolest } = SURGE_NIGHT

  it('burns open until his first hit, and for as long as the hits keep coming', () => {
    expect(crownCrusted(-1)).toBe(false)
    expect(crownHeat(-1)).toBe(1)
    // Two hits a second, one missed.
    for (let t = 0; t <= 1; t += 0.05) expect(crownCrusted(t)).toBe(false)
  })

  it('cools as it is left alone, crusts shut, then flares open again', () => {
    expect(crownHeat(0)).toBe(1)
    expect(crownHeat(letUpS / 2)).toBeLessThan(crownHeat(letUpS / 4))
    expect(crownHeat(letUpS - 1e-6)).toBeCloseTo(coolest)
    expect(crownCrusted(letUpS + 0.01)).toBe(true)
    expect(crownCrusted(letUpS + crustS - 0.01)).toBe(true)
    expect(crownCrusted(letUpS + crustS + 0.01)).toBe(false)
    expect(crownHeat(letUpS + crustS + 0.01)).toBeGreaterThan(0.95)
  })
})
