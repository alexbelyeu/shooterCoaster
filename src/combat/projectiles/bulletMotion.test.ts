import { describe, expect, it } from 'vitest'
import { WEAPONS } from '@/combat/weapons/weaponTypes'
import {
  BULLETS_PER_GUN, BULLET_LIFETIME_MS, BULLET_SPEED_PER_SEC, MAX_BULLET_STEP_SEC, collideSegment, countsAsHit, hitWidthOn, hasHit, noCountedHit, recordHit, resetPierce, segmentHitAt, stepBullet, stopped, iceMet, nearestIceOnSegment, type IceCandidate, type PierceState,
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
  const bullet = (): PierceState<string> => ({ pierce: 1, hitCount: 0, hitTargets: [null, null, null], answered: false })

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

  it('counts one hit a shot, whether scenery or a target comes first, and each shot of a burst (#2688)', () => {
    const all = () => true
    const shot = () => {
      const b = bullet()
      resetPierce(b, 3)
      expect(countsAsHit(b, all)).toBe(true)
      return b
    }
    const sceneryFirst = shot()
    sceneryFirst.answered = true
    expect(countsAsHit(sceneryFirst, all)).toBe(false)
    const targetFirst = shot()
    recordHit(targetFirst, 'a')
    expect(countsAsHit(targetFirst, all)).toBe(false)
    resetPierce(sceneryFirst, 1)
    expect(countsAsHit(sceneryFirst, all)).toBe(true)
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

describe('collideSegment', () => {
  interface T { id: string; kind?: string; radiusSq: number; hitThisFrame: boolean; at: { x: number; y: number; z: number }; getPosition(): { x: number; y: number; z: number } }
  const target = (id: string, z: number, kind?: string): T => ({
    id, kind, radiusSq: 100, hitThisFrame: false, at: { x: 0, y: 0, z }, getPosition() { return this.at },
  })
  const bullet = (pierce = 1) => ({
    prev: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: -500 }, hitScale: 1, pierce, hitCount: 0, hitTargets: [null, null, null] as (T | null)[], answered: false,
  })
  const hits = (b: ReturnType<typeof bullet>, targets: T[]) => {
    const order: string[] = []
    const spent = collideSegment(b, targets, null, (t) => { t.hitThisFrame = true; order.push(t.id) })
    return { order, spent }
  }

  it('gives the bullet to the enemy when its segment crosses a decoy registered first (#1369)', () => {
    // The decoy is nearer on the segment and first in the list, as the mirrors register at mount.
    expect(hits(bullet(), [target('mirror:0', -100, 'decoy'), target('enemy', -300)])).toEqual({ order: ['enemy'], spent: true })
  })

  it('lets a decoy take a bullet that no real target spent', () => {
    expect(hits(bullet(), [target('mirror:0', -100, 'decoy'), target('enemy', -300)].map((t, i) => (i === 1 ? { ...t, at: { x: 50, y: 0, z: -300 } } : t))))
      .toEqual({ order: ['mirror:0'], spent: true })
    expect(hits(bullet(2), [target('mirror:0', -100, 'decoy'), target('enemy', -300)])).toEqual({ order: ['enemy', 'mirror:0'], spent: true })
  })

  it('hits a bystander only when nothing else is on the segment (#1391)', () => {
    expect(hits(bullet(), [target('climber', -100, 'bystander'), target('pest', -300)])).toEqual({ order: ['pest'], spent: true })
    expect(hits(bullet(), [target('climber', -100, 'bystander')])).toEqual({ order: ['climber'], spent: true })
    // A piercing bullet that spent nothing on the pest's turn still takes the bystander after it.
    expect(hits(bullet(2), [target('climber', -100, 'bystander'), target('pest', -300)])).toEqual({ order: ['pest', 'climber'], spent: true })
  })

  it('takes one boss weak point with a line shot, and everything else on its path (#2411)', () => {
    const boss = () => [target('a', -100), { ...target('boss:1', -200), weakPoint: true as const }, { ...target('boss:2', -300), weakPoint: true as const }, target('b', -400)]
    const line = { ...bullet(16), hitTargets: new Array<T | null>(16).fill(null), weapon: { shot: { kind: 'line' } } }
    expect(hits(line, boss())).toEqual({ order: ['a', 'boss:1', 'b'], spent: false })
    // Its next frame, on past the hit.
    const later = boss().slice(2)
    expect(hits(line, later).order).toEqual(['b'])
    expect(hits(bullet(3), boss()).order).toEqual(['a', 'boss:1', 'boss:2'])
  })

  it('widens the lane of a wide shot for enemies only (#2411)', () => {
    const aside = (t: T) => ({ ...t, at: { ...t.at, x: 15 } })
    const near = [aside(target('enemy', -100)), aside(target('climber', -200, 'bystander')), aside(target('ring', -200, 'pickup')), { ...aside(target('boss', -300)), weakPoint: true as const }]
    const wide = { ...bullet(16), hitTargets: new Array<T | null>(16).fill(null), weapon: { hitWidth: 2 } }
    expect(hits(wide, near).order).toEqual(['enemy'])
  })

  it('judges a wide shot by its own lane on an enemy, by the target alone on anything else (#2425)', () => {
    expect(hitWidthOn({}, { hitWidth: 2.5 })).toBe(2.5)
    expect(hitWidthOn({}, undefined)).toBe(1)
    expect(hitWidthOn({ kind: 'pickup' }, { hitWidth: 2.5 })).toBe(1)
    expect(hitWidthOn({ weakPoint: true }, { hitWidth: 2.5 })).toBe(1)
  })

  it('skips targets already hit, and ids outside the e2e prefix', () => {
    const b = bullet(3)
    const enemy = target('enemy', -300)
    enemy.hitThisFrame = true
    expect(hits(b, [enemy, target('other', -200)]).order).toEqual(['other'])
    const only: string[] = []
    collideSegment(bullet(), [target('a', -100), target('b', -200)], 'b', (t) => { only.push(t.id) })
    expect(only).toEqual(['b'])
  })

  it('says how far along its segment the bullet got (#2705)', () => {
    const stop = (b: ReturnType<typeof bullet>, targets: T[]) => {
      collideSegment(b, targets, null, (t) => { t.hitThisFrame = true }, true)
      return stopped.at
    }
    expect(stop(bullet(), [target('enemy', -300)])).toBeCloseTo(0.6)
    expect(stop(bullet(), [target('climber', -100, 'bystander')])).toBeCloseTo(0.2)
    const frozen = bullet(3)
    expect(stop(frozen, [target('ice', -200, 'statue')])).toBeCloseTo(0.4)
    expect(countsAsHit(frozen, () => true)).toBe(false)
    expect(stop(bullet(3), [target('enemy', -300)])).toBe(1)
    expect(stop(bullet(), [])).toBe(1)
  })

  it('stops at the nearest standing ice statue: nothing behind it is hit, piercing or not (#1381)', () => {
    const shoot = (b: ReturnType<typeof bullet>, targets: T[], only: string | null = null) => {
      const order: string[] = []
      const spent = collideSegment(b, targets, only, (t) => { t.hitThisFrame = true; order.push(t.id) }, true)
      return { order, spent }
    }
    expect(shoot(bullet(3), [target('enemy', -300), target('ice', -200, 'statue')])).toEqual({ order: ['ice'], spent: true })
    // In front of the ice it is hit; a decoy behind it is not.
    expect(shoot(bullet(3), [target('ice', -200, 'statue'), target('enemy', -100), target('mirror:0', -300, 'decoy')]))
      .toEqual({ order: ['enemy', 'ice'], spent: true })
    // A statue another bullet hit this frame still stops this one, without a second hit.
    const struck = target('ice', -200, 'statue')
    struck.hitThisFrame = true
    expect(shoot(bullet(), [struck, target('enemy', -300)])).toEqual({ order: [], spent: true })
    // Ice is passed by without `iceStands`, and by an e2e `only` bullet.
    expect(hits(bullet(), [target('ice', -200, 'statue'), target('enemy', -300)])).toEqual({ order: ['enemy'], spent: true })
    expect(shoot(bullet(), [target('ice', -200, 'statue'), target('enemy', -300)], 'enemy')).toEqual({ order: ['enemy'], spent: true })
  })
})

describe('the pool', () => {
  it('has room for every bullet one gun can have in the air, so two never drop a shot (#2693)', () => {
    for (const { fireIntervalMs, spread } of Object.values(WEAPONS)) {
      expect(Math.ceil(BULLET_LIFETIME_MS / fireIntervalMs + 1) * spread.count).toBeLessThanOrEqual(BULLETS_PER_GUN)
    }
  })
})
