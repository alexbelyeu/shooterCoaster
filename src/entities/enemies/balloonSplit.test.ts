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

  it('opens the bunch up and out of view: apart at once, a third of a turn between headings, gone after its seconds', () => {
    const origin = new THREE.Vector3(100, 500, -200)
    const at = (i: number, age: number) => loosePosition(new THREE.Vector3(), origin, i, 0.7, age)
    expect(at(0, 0).distanceTo(origin)).toBeLessThan(LOOSE_FLIGHT.wobble + 1e-9)
    const end = LOOSE_FLIGHT.seconds
    for (let i = 0; i < BALLOON_SPLIT.loose; i++) {
      const p = at(i, end)
      // Climbing faster than it spreads: up and out of the frame, not across it.
      expect(p.y - origin.y).toBeGreaterThan(Math.hypot(p.x - origin.x, p.z - origin.z))
      expect(p.y - origin.y).toBeGreaterThan(900)
    }
    // Each pair a third of a turn apart, so a second apart they are well out of one aim circle.
    expect(at(0, 1).distanceTo(at(1, 1))).toBeGreaterThan(250)
    expect(at(1, 1).distanceTo(at(2, 1))).toBeGreaterThan(250)
    expect(looseEscaped(end - 0.01)).toBe(false)
    expect(looseEscaped(end)).toBe(true)
  })
})
