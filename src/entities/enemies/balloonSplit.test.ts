import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { BALLOON_SPLIT, looseBalloonCount } from '@/levels/balloonSplit'
import { bunchBonus } from './balloonBunch'
import { LOOSE_FLIGHT, looseEscaped, loosePosition } from './balloonSplit.hot'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { computeMaxScore, SCORE_VALUES } from '@/levels/scoring'
import { scoreLimits } from '@/levels/scoreLimits'

describe('balloon animal split (#1608)', () => {
  it('counts three loose balloons a balloon animal, none for anything else', () => {
    expect(looseBalloonCount([{ type: 'balloonAnimal', count: 5 }, { type: 'balloon', count: 20 }, { type: 'crow', count: 4 }])).toBe(15)
    expect(looseBalloonCount([{ type: 'balloon', count: 20 }])).toBe(0)
  })

  it('pays BUNCH! on the shot that catches the last of the three, and only then', () => {
    expect(bunchBonus(1)).toBeNull()
    expect(bunchBonus(2)).toBeNull()
    expect(bunchBonus(3)).toEqual({ points: BALLOON_SPLIT.bunch, label: 'BUNCH!' })
    expect(bunchBonus(4)).toBeNull()
  })

  it('counts every loose balloon and bunch in maxScore', () => {
    const waves = [{ type: 'balloonAnimal' as const, count: 2 }]
    expect(computeMaxScore(waves)).toBe(2 * SCORE_VALUES.balloonAnimal + 6 * SCORE_VALUES.balloon + 2 * BALLOON_SPLIT.bunch)
  })

  it("level 1's loose balloons are kills the server's limits allow", () => {
    const level1 = getLevelConfig('level1')!
    const loose = looseBalloonCount(level1.enemies)
    expect(loose).toBeGreaterThan(0)
    const waveKills = level1.enemies.reduce((n, w) => n + w.count, 0)
    expect(scoreLimits(level1).maxKills).toBeGreaterThanOrEqual(waveKills + loose)
  })

  it('bursts the bunch apart across the view (here x, the rider on z) at the pop, then out and up out of view, gone after its seconds (#1913)', () => {
    const origin = new THREE.Vector3(100, 500, -200)
    const side = new THREE.Vector3(1, 0, 0)
    const at = (i: number, age: number) => loosePosition(new THREE.Vector3(), origin, side, i, 0.7, age)
    for (let i = 0; i < BALLOON_SPLIT.loose; i++) {
      const p = at(i, 0)
      expect(Math.abs(p.z - origin.z)).toBeLessThanOrEqual(LOOSE_FLIGHT.wobble)
      expect(p.distanceTo(at((i + 1) % BALLOON_SPLIT.loose, 0))).toBeGreaterThan(0.8 * LOOSE_FLIGHT.burst)
    }
    const end = LOOSE_FLIGHT.seconds
    for (let i = 0; i < BALLOON_SPLIT.loose; i++) {
      const p = at(i, end)
      expect(p.y - origin.y).toBeGreaterThan(Math.hypot(p.x - origin.x, p.z - origin.z))
      expect(p.y - origin.y).toBeGreaterThan(900)
    }
    expect(at(0, 1).distanceTo(at(1, 1))).toBeGreaterThan(250)
    expect(at(1, 1).distanceTo(at(2, 1))).toBeGreaterThan(250)
    expect(looseEscaped(end - 0.01)).toBe(false)
    expect(looseEscaped(end)).toBe(true)
  })
})
