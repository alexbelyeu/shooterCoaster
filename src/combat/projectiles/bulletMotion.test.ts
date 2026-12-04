import { describe, expect, it } from 'vitest'
import {
  BULLET_SPEED_PER_SEC, MAX_BULLET_STEP_SEC, hasHit, noCountedHit, recordHit, resetPierce, segmentHitAt, stepBullet, iceMet, nearestIceOnSegment, type IceCandidate, type PierceState,
} from './bulletMotion.hot'

/** Simulate `seconds` of flight at a fixed frame rate; return the distance covered. */
function flyFor(seconds: number, fps: number): number {
  const pos = { x: 0, y: 0, z: 0 }
  const dir = { x: 0, y: 0.6, z: -0.8 }
  const frames = Math.round(seconds * fps)
  for (let i = 0; i < frames; i++) stepBullet(pos, dir, BULLET_SPEED_PER_SEC, 1 / fps)
  return Math.hypot(pos.x, pos.y, pos.z)
}

describe('stepBullet', () => {
  it('covers the same distance per second at 20, 30 and 60 fps', () => {
    const at60 = flyFor(1, 60)
    expect(at60).toBeCloseTo(BULLET_SPEED_PER_SEC, 6)
    expect(flyFor(1, 20)).toBeCloseTo(at60, 6)
    expect(flyFor(1, 30)).toBeCloseTo(at60, 6)
    expect(flyFor(2, 20)).toBeCloseTo(2 * at60, 6)
  })

  it('keeps the old 14 units per frame at 60 fps', () => {
    const pos = { x: 0, y: 0, z: 0 }
    stepBullet(pos, { x: 0, y: 0, z: -1 }, BULLET_SPEED_PER_SEC, 1 / 60)
    expect(pos.z).toBeCloseTo(-14, 6)
  })

  it('clamps a stall-sized delta and ignores negative ones', () => {
    const pos = { x: 0, y: 0, z: 0 }
    stepBullet(pos, { x: 1, y: 0, z: 0 }, 100, 10)
    expect(pos.x).toBeCloseTo(100 * MAX_BULLET_STEP_SEC, 6)
    stepBullet(pos, { x: 1, y: 0, z: 0 }, 100, -1)
    expect(pos.x).toBeCloseTo(100 * MAX_BULLET_STEP_SEC, 6)
  })
})

describe('segmentHitAt', () => {
  it('hits a sphere the segment passes through, even if both ends are outside it', () => {
    // A 500-unit step (a slow frame) straight through a radius-10 target at z=-250.
    expect(segmentHitAt(0, 0, 0, 0, 0, -500, 0, 0, -250, 100)).toBeGreaterThanOrEqual(0)
  })

  it('misses a sphere beside the path', () => {
    expect(segmentHitAt(0, 0, 0, 0, 0, -500, 11, 0, -250, 100)).toBe(-1)
    expect(segmentHitAt(0, 0, 0, 0, 0, -500, 9, 0, -250, 100)).toBeGreaterThanOrEqual(0)
  })

  it('only counts the swept segment, not the infinite line', () => {
    expect(segmentHitAt(0, 0, 0, 0, 0, -100, 0, 0, -150, 100)).toBe(-1) // ahead
    expect(segmentHitAt(0, 0, 0, 0, 0, -100, 0, 0, 50, 100)).toBe(-1) // behind
    expect(segmentHitAt(0, 0, 0, 0, 0, -100, 0, 0, -105, 100)).toBeGreaterThanOrEqual(0) // end inside
  })

  it('degenerates to a point test for a zero-length segment', () => {
    expect(segmentHitAt(1, 2, 3, 1, 2, 3, 1, 2, 5, 9)).toBeGreaterThanOrEqual(0)
    expect(segmentHitAt(1, 2, 3, 1, 2, 3, 1, 2, 7, 9)).toBe(-1)
  })
})

describe('nearestIceOnSegment (Flash Freeze, #1381)', () => {
  const at = (x: number, y: number, z: number, kind: IceCandidate['kind'] | null = 'statue'): IceCandidate => ({ kind: kind ?? undefined, radiusSq: 16, getPosition: () => ({ x, y, z }) })
  // The eye at the origin, an enemy 100 ahead: the e2e player's line, ending at the victim (before = 1).
  const line = (targets: IceCandidate[], before = 1) => nearestIceOnSegment(0, 0, 0, 0, 0, -100, targets, 1, before)

  it('a statue between the eye and an enemy takes the shot, and says where it was met', () => {
    expect(line([at(0.5, 0, -50)])).toBe(0)
    expect(iceMet.at).toBeCloseTo(0.5)
  })

  it('a statue beside the line, behind the enemy or level with it is no cover', () => {
    expect(line([at(12, 0, -50)])).toBe(-1)
    expect(line([at(0, 0, -150)])).toBe(-1)
    expect(line([at(0, 0, -100)])).toBe(-1)
    expect(iceMet.at).toBe(-1)
  })

  it('only statues count: an enemy, a pickup or a prop in the line is not ice', () => {
    expect(line([at(0, 0, -50, null), at(0, 0, -40, 'pickup'), at(0, 0, -30, 'prop')])).toBe(-1)
  })

  it('the nearest of two statues in the line takes the shot', () => {
    expect(line([at(0, 0, -70), at(0, 0, -40)])).toBe(1)
  })

  it('a bullet step meets ice anywhere along it, its sphere scaled by the shot\'s hit scale', () => {
    expect(nearestIceOnSegment(0, 0, 0, 0, 0, -100, [at(0, 0, -103)], 1, 2)).toBe(0)
    expect(nearestIceOnSegment(0, 0, 0, 0, 0, -100, [at(6, 0, -50)], 1, 2)).toBe(-1)
    expect(nearestIceOnSegment(0, 0, 0, 0, 0, -100, [at(6, 0, -50)], 2, 2)).toBe(0)
  })
})

describe('piercing', () => {
  const bullet = (): PierceState<string> => ({ pierce: 1, hitCount: 0, hitTargets: [null, null, null] })

  it('a normal bullet is spent on its first hit', () => {
    const b = bullet()
    resetPierce(b, 1)
    expect(recordHit(b, 'a')).toBe(true)
  })

  it('a piercing bullet hits 3 distinct targets, never the same one twice', () => {
    const b = bullet()
    resetPierce(b, 3)
    expect(recordHit(b, 'a')).toBe(false)
    expect(hasHit(b, 'a')).toBe(true)
    expect(hasHit(b, 'b')).toBe(false)
    expect(recordHit(b, 'b')).toBe(false)
    expect(recordHit(b, 'c')).toBe(true)
  })

  it('a hit that does not count leaves the next one the first that counts (a bystander, #629)', () => {
    const b = bullet()
    resetPierce(b, 3)
    const counts = (t: string) => t !== 'bystander'
    expect(noCountedHit(b, counts)).toBe(true)
    recordHit(b, 'bystander')
    expect(noCountedHit(b, counts)).toBe(true)
    recordHit(b, 'a')
    expect(noCountedHit(b, counts)).toBe(false)
  })

  it('a reused bullet forgets its old targets', () => {
    const b = bullet()
    resetPierce(b, 3)
    recordHit(b, 'a')
    resetPierce(b, 1)
    expect(hasHit(b, 'a')).toBe(false)
    expect(b.hitTargets).toEqual([null, null, null])
  })

  it('never pierces more than the hit list holds', () => {
    const b = bullet()
    resetPierce(b, 9)
    expect(b.pierce).toBe(3)
  })
})
