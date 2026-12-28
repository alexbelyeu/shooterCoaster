import { describe, expect, it } from 'vitest'
import type { EnemyType } from '@/types/level'
import { rideSpeeds } from '@/track/ridePhysics'
import type { ArcTable } from '@/track/arcLength'
import { runReach } from '@/levels/bossWin'
import { countJoin, fromRelease, newSpawnRun, releaseEventsOf, stillUp, waveArrival } from './spawnRun'
import { CLEAR_CHECK_SECONDS, LEAVE_CHECK_SECONDS, clearCheckDue, countGone, leaveCheckDue, markLeavers } from './spawnRun.hot'

const at = { x: 0, y: 0, z: 0 }

describe('countJoin', () => {
  it('numbers each enemy to mount, and counts it', () => {
    const run = newSpawnRun(1)
    const join = { kind: 'mount', type: 'ghostLantern', from: at, to: at, seconds: 1 } as const
    expect([countJoin(run, join), countJoin(run, join)]).toEqual([['joined-0'], ['joined-1']])
    expect(run.joined).toBe(2)
    expect(run.joinedTypes.get('joined-1')).toBe('ghostLantern')
  })

  it('counts a split sent twice once (#1955)', () => {
    const run = newSpawnRun(1)
    const split = { kind: 'split', type: 'balloon', ids: ['a', 'b'] } as const
    expect(countJoin(run, split)).toEqual(['a', 'b'])
    expect(countJoin(run, split)).toEqual([])
    expect(run.joined).toBe(2)
    expect(run.mounted).toBe(0)
  })
})

describe('waveArrival', () => {
  it('holds a hard-route wave while the switch can be shot, and drops it past the sign on the easy route', () => {
    const run = newSpawnRun(1)
    const wave = { route: 'hard' } as const
    expect(waveArrival(run, wave, 'easy', 1.2, 0.3)).toBe('wait')
    expect(waveArrival(run, wave, 'easy', 1.3, 0.3)).toBe('off')
    expect(waveArrival(run, wave, 'hard', 1.2, 0.3)).toBe('now')
  })

  it('holds a released wave until its own event is heard', () => {
    const run = newSpawnRun(1)
    const wave = { releasedBy: 'titan:pound' }
    run.released.set('titan:dive', { at })
    expect(waveArrival(run, wave, 'easy', 0, undefined)).toBe('wait')
    run.released.set('titan:pound', { at })
    expect(waveArrival(run, wave, 'easy', 0, undefined)).toBe('now')
  })

  it('brings any other wave straight in', () => {
    expect(waveArrival(newSpawnRun(1), {}, 'easy', 0, undefined)).toBe('now')
  })
})

describe('a release event', () => {
  it('is listened for once, however many waves it lets out', () => {
    const wave = { type: 'bat', count: 1 } as const
    expect(releaseEventsOf([{ ...wave, releasedBy: 'x' }, wave, { ...wave, releasedBy: 'x' }, { ...wave, releasedBy: 'y' }])).toEqual(['x', 'y'])
  })

  it('sends its wave in from where it says, and leaves a member with no fly-in and any other wave alone', () => {
    const run = newSpawnRun(1)
    run.released.set('x', { at: { x: 9, y: 8, z: 7 }, extra: 0.5 })
    const flying = { position: at, entry: { from: at, spin: 0, seconds: 1 } }
    const still = { position: at }
    expect(fromRelease(run, { releasedBy: 'x' }, flying).entry).toEqual({ from: { x: 9, y: 8, z: 7 }, spin: 0, seconds: 1.5 })
    expect(fromRelease(run, { releasedBy: 'x' }, still)).toBe(still)
    expect(fromRelease(run, {}, flying)).toBe(flying)
  })
})

it('stillUp leaves out the shot and the leaving', () => {
  const run = newSpawnRun(1)
  run.killed.add('a')
  run.leaving.add('b')
  expect([...stillUp(run, new Map([['a', 1], ['b', 2], ['c', 3]]))]).toEqual([['c', 3]])
})

describe('the checks', () => {
  it('looks for leavers every LEAVE_CHECK_SECONDS', () => {
    const run = newSpawnRun(1)
    expect([0, LEAVE_CHECK_SECONDS / 2, LEAVE_CHECK_SECONDS].map((t) => leaveCheckDue(run, t))).toEqual([true, false, true])
  })

  it('looks for a win only once the boss is beaten, every CLEAR_CHECK_SECONDS, until the run is cleared', () => {
    const run = newSpawnRun(1)
    expect(clearCheckDue(run, 40, 0, undefined)).toBe(false)
    run.bossBeaten = true
    expect([40, 40 + CLEAR_CHECK_SECONDS / 2, 40 + CLEAR_CHECK_SECONDS].map((t) => clearCheckDue(run, t, 0, undefined))).toEqual([true, false, true])
    run.cleared = true
    expect(clearCheckDue(run, 50, 0, undefined)).toBe(false)
  })

  it('waits for the tow to set the car down (#1890)', () => {
    const run = newSpawnRun(1)
    run.bossBeaten = true
    const tow = { from: 0.4, to: 0.6 }
    expect([[40, 0.5], [41, 0.6]].map(([s, t]) => clearCheckDue(run, s, t, tow))).toEqual([false, true])
  })
})

describe('who leaves', () => {
  /** A flat ring, ridden from angle 0 at a steady 100 units a second. */
  const N = 400
  const R = 2000
  const angle = Float64Array.from({ length: N }, (_, i) => (i / N) * Math.PI * 2)
  const table: ArcTable = {
    count: N, length: 2 * Math.PI * R, x: angle.map((a) => Math.cos(a) * R), y: new Float64Array(N), z: angle.map((a) => Math.sin(a) * R),
    s: angle.map((a) => a * R), t: angle.map((a) => a / (Math.PI * 2)),
  }
  const ridden = runReach(table, rideSpeeds({ rollerSpeed: 0.001, minRollerSpeed: 0.001 }))
  const reach = { ...ridden, profile: ridden.profile.map((_, tenth) => tenth * 10) }
  const flat = () => -100
  const eye = { x: R, y: 8, z: 0 }
  const FAR = { x: 1e5, y: 0, z: 1e5 }
  const AHEAD = { x: R, y: 0, z: 150 }
  const targets = (spots: Record<string, typeof at>) => Object.entries(spots).map(([id, p]) => ({ id, getPosition: () => p }))
  const types = (o: Record<string, EnemyType>) => new Map(Object.entries(o))

  it('marks a bat out of the rest of the ride, never one ahead of the car, a kind that stays or a target of no wave', () => {
    const run = newSpawnRun(1)
    markLeavers(run, targets({ gone: FAR, near: AHEAD, stays: FAR, boss: FAR }), types({ gone: 'bat', near: 'bat', stays: 'balloon' }), reach, flat, eye, 0, 0)
    expect([...run.leaving]).toEqual(['gone'])
  })

  it('counts out for the win what is out of reach and what leaves with the boss, joined enemies too', () => {
    const run = newSpawnRun(1)
    run.joinedTypes.set('joined-0', 'balloon')
    const up = targets({ snow: AHEAD, near: AHEAD, far: FAR, 'joined-0': FAR, boss: FAR })
    expect(countGone(run, up, types({ snow: 'snowman', near: 'balloon', far: 'balloon' }), reach, flat, eye, 0, 0)).toBe(3)
  })

  it('counts a follower out only when it is too far back to catch the car (#1124)', () => {
    const crow = types({ c: 'crow' })
    // The run's last second, the rider far round the ring.
    const [t, s] = [0.5, 59]
    const back = { x: R, y: 0, z: 0 }
    const there = { x: -R, y: 8, z: 0 }
    const beside = { x: R + 40, y: 8, z: 0 }
    expect(countGone(newSpawnRun(1), targets({ c: back }), crow, reach, flat, there, t, s)).toBe(1)
    expect(countGone(newSpawnRun(1), targets({ c: back }), crow, reach, flat, beside, t, s)).toBe(0)
  })
})
