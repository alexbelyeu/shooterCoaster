import { describe, expect, it } from 'vitest'
import {
  PICKUP_ASSIST_WEIGHT, STRONG_MOUSE_ASSIST_RADIUS_PX, STRONG_TOUCH_ASSIST_RADIUS_PX, TOUCH_ASSIST_RADIUS_PX, TOUCH_HIT_SCALE, assistRadiusPx, assistWeight, hitScaleFor, pickAssistTarget,
} from './aimAssist'

describe('aim assist', () => {
  const xs = [100, 200, 130]
  const ys = [100, 100, 140]

  it('picks the nearest candidate within the radius', () => {
    expect(pickAssistTarget(105, 105, xs, ys, 3, 44)).toBe(0)
    expect(pickAssistTarget(125, 130, xs, ys, 3, 44)).toBe(2)
    expect(pickAssistTarget(230, 100, xs, ys, 3, 44)).toBe(1) // 30 px off
  })

  it('returns -1 when nothing is close enough, or with no radius', () => {
    expect(pickAssistTarget(300, 300, xs, ys, 3, 44)).toBe(-1)
    expect(pickAssistTarget(100, 100, xs, ys, 3, 0)).toBe(-1)
    expect(pickAssistTarget(100, 100, xs, ys, 0, 44)).toBe(-1)
  })

  it('only considers the first `count` candidates', () => {
    expect(pickAssistTarget(120, 125, xs, ys, 3, 44)).toBe(2)
    expect(pickAssistTarget(120, 125, xs, ys, 2, 44)).toBe(0)
  })

  it('a lighter weight shortens the reach and loses a tie (weapon pickups)', () => {
    const px = [100, 130]
    const py = [100, 100]
    const w = [PICKUP_ASSIST_WEIGHT, 1]
    expect(pickAssistTarget(115, 100, px, py, 2, 44, w)).toBe(1)
    expect(pickAssistTarget(100, 100, px, py, 1, 44, w)).toBe(0)
    expect(pickAssistTarget(100 + 44 * PICKUP_ASSIST_WEIGHT + 1, 100, px, py, 1, 44, w)).toBe(-1)
  })

  it('normal (the default) assists touch only; mouse and pen aim stay exact', () => {
    expect(assistRadiusPx('touch', 'normal')).toBe(TOUCH_ASSIST_RADIUS_PX)
    expect(TOUCH_ASSIST_RADIUS_PX).toBe(44)
    expect(assistRadiusPx('mouse', 'normal')).toBe(0)
    expect(assistRadiusPx('pen', 'normal')).toBe(0)
    expect(hitScaleFor('touch', 'normal')).toBe(TOUCH_HIT_SCALE)
    expect(hitScaleFor('mouse', 'normal')).toBe(1)
    expect(hitScaleFor('pen', 'normal')).toBe(1)
    expect(TOUCH_HIT_SCALE).toBeGreaterThan(1)
    expect(TOUCH_HIT_SCALE).toBeLessThan(1.5)
  })

  it('off assists no pointer and keeps every bullet exact (#1286)', () => {
    for (const kind of ['touch', 'mouse', 'pen'] as const) {
      expect(assistRadiusPx(kind, 'off')).toBe(0)
      expect(hitScaleFor(kind, 'off')).toBe(1)
    }
  })

  it('strong widens the touch snap and gives mouse and pen a small one (#1286)', () => {
    expect(assistRadiusPx('touch', 'strong')).toBe(STRONG_TOUCH_ASSIST_RADIUS_PX)
    expect(STRONG_TOUCH_ASSIST_RADIUS_PX).toBeGreaterThan(TOUCH_ASSIST_RADIUS_PX)
    expect(assistRadiusPx('mouse', 'strong')).toBe(STRONG_MOUSE_ASSIST_RADIUS_PX)
    expect(assistRadiusPx('pen', 'strong')).toBe(STRONG_MOUSE_ASSIST_RADIUS_PX)
    expect(STRONG_MOUSE_ASSIST_RADIUS_PX).toBeGreaterThan(0)
    expect(STRONG_MOUSE_ASSIST_RADIUS_PX).toBeLessThan(TOUCH_ASSIST_RADIUS_PX)
    expect(hitScaleFor('touch', 'strong')).toBe(TOUCH_HIT_SCALE)
    expect(hitScaleFor('mouse', 'strong')).toBe(1)
  })
})

describe('aim assist and bystanders (#518)', () => {
  it('never pulls toward a bystander, even the nearest', () => {
    expect(assistWeight('bystander')).toBe(0)
    // A reflection in the Hall of Mirrors (#1369): never snapped to.
    expect(assistWeight('decoy')).toBe(0)
    expect(assistWeight('pickup')).toBe(PICKUP_ASSIST_WEIGHT)
    expect(assistWeight(undefined)).toBe(1)
    const weights = [assistWeight('bystander'), assistWeight(undefined)]
    expect(pickAssistTarget(100, 100, [100, 130], [100, 100], 2, 44, weights)).toBe(1)
    expect(pickAssistTarget(100, 100, [100], [100], 1, 44, [0])).toBe(-1)
  })

  it('picks the pest touching a climber (belay duty, #1391), whichever is nearer the pointer or first in the list', () => {
    // The climber under the pointer, the pest a few pixels off it, both well inside the circle.
    const weights = [assistWeight('bystander'), assistWeight(undefined)]
    expect(pickAssistTarget(200, 200, [200, 206], [200, 203], 2, 44, weights)).toBe(1)
    expect(pickAssistTarget(206, 203, [206, 200], [203, 200], 2, 44, [assistWeight(undefined), assistWeight('bystander')])).toBe(0)
  })
})

describe('aim assist and the hidden golden target (#1304)', () => {
  it('pulls toward it like a pickup: an enemy as near wins the tie', () => {
    expect(assistWeight('bonus')).toBe(PICKUP_ASSIST_WEIGHT)
    expect(assistWeight('prop')).toBe(PICKUP_ASSIST_WEIGHT)
    const weights = [assistWeight('bonus'), assistWeight(undefined)]
    expect(pickAssistTarget(100, 100, [100, 100], [110, 90], 2, 44, weights)).toBe(1)
    expect(pickAssistTarget(100, 100, [100], [100], 1, 44, [assistWeight('bonus')])).toBe(0)
  })
})

describe('aim assist and a junction\'s switch (#702)', () => {
  it('never snaps a tap onto the route switch, even beside an enemy', () => {
    expect(assistWeight('switch')).toBe(0)
    const weights = [assistWeight('switch'), assistWeight(undefined)]
    expect(pickAssistTarget(100, 100, [100, 140], [100, 100], 2, 44, weights)).toBe(1)
  })
})
