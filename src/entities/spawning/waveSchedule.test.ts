import { describe, expect, it } from 'vitest'
import { getAllLevels } from '@/levels/LevelRegistry'
import { RUN_SECONDS } from '@/levels/pacing'
import { WAVE_TELL_SECONDS, enemiesLeft, enemyCounts, newWaveProgress, nextWaveDue, onRoute, openingWave, tickWaves, waveWindows } from './waveSchedule'

/** Ticks the schedule at each elapsed time; returns the events in order. */
function run(delays: number[], times: number[], progress = newWaveProgress(delays.length)) {
  const events: string[] = []
  for (const t of times) {
    tickWaves(delays, t, progress, (i) => events.push(`tell ${i} @${t}`), (i) => void events.push(`arrive ${i} @${t}`))
  }
  return events
}

describe('tickWaves', () => {
  it('tells each delayed wave a second early, then brings it in on time', () => {
    const times = Array.from({ length: 50 }, (_, i) => i)
    expect(run([0, 20, 45], times)).toEqual(['tell 1 @19', 'arrive 1 @20', 'tell 2 @44', 'arrive 2 @45'])
  })

  it('runs an arrival that is not done yet again each tick until it is (a route wave waiting on its route, #720)', () => {
    const progress = newWaveProgress(2)
    const events: string[] = []
    for (const t of [0, 16, 17, 17.5, 18, 18.2, 30]) {
      tickWaves([0, 17], t, progress, () => {}, (i) => {
        events.push(`arrive ${i} @${t}`)
        return t >= 18
      })
    }
    expect(events).toEqual(['arrive 1 @17', 'arrive 1 @17.5', 'arrive 1 @18'])
    expect(nextWaveDue([0, 17], progress)).toBeNull()
  })

  it("hands a tell its own wave's second, with an unlabelled wave still to come a second before it (#3238)", () => {
    const delays = [0, 14, 13]
    const progress = newWaveProgress(3)
    const tells: { wave: number; due: number; at: number; next: number | null }[] = []
    for (const at of [11, 12, 13]) {
      tickWaves(delays, at, progress, (wave, due) => tells.push({ wave, due, at, next: nextWaveDue(delays, progress) }), () => {})
    }
    expect(tells).toEqual([
      { wave: 2, due: 13, at: 12, next: 13 },
      { wave: 1, due: 14, at: 13, next: 13 },
    ])
  })

  it('gives waves live from the start no tell and no arrival', () => {
    expect(run([0, 0], [0, 10, 100])).toEqual([])
  })

  it('a pause holds the level time, so resuming continues the schedule without replays (#198)', () => {
    const progress = newWaveProgress(3)
    const before = run([0, 20, 45], [0, 5, 19, 20, 25], progress)
    const after = run([0, 20, 45], [25, 30, 44, 45, 60], progress)
    expect(before).toEqual(['tell 1 @19', 'arrive 1 @20'])
    expect(after).toEqual(['tell 2 @44', 'arrive 2 @45'])
  })

  it('pause at t, resume after any wall time: the next wave is still due at its original level-time offset (#152)', () => {
    const delays = [0, 20, 45]
    const progress = newWaveProgress(3)
    run(delays, [0, 12], progress)
    expect(nextWaveDue(delays, progress)).toBe(20)
    expect(run(delays, [12, 12, 12], progress)).toEqual([])
    expect(nextWaveDue(delays, progress)).toBe(20)
    expect(run(delays, [13, 19, 20], progress)).toEqual(['tell 1 @19', 'arrive 1 @20'])
    expect(nextWaveDue(delays, progress)).toBe(45)
    run(delays, [45], progress)
    run(delays, [46], progress)
    expect(nextWaveDue(delays, progress)).toBeNull()
  })

  it('a slow frame past both times still tells before the arrival, on the next tick', () => {
    expect(run([0, 15], [10, 17, 18])).toEqual(['tell 1 @17', 'arrive 1 @18'])
  })

  it('a fresh progress replays the schedule for a new run', () => {
    const times = [0, 14, 15]
    const progress = newWaveProgress(2)
    expect(run([0, 15], times, progress)).toEqual(['tell 1 @14', 'arrive 1 @15'])
    expect(run([0, 15], times, progress)).toEqual([])
    expect(run([0, 15], times)).toEqual(['tell 1 @14', 'arrive 1 @15'])
  })

  it('every level wave is on a whole second and arrives on time within its level timer', () => {
    for (const level of getAllLevels()) {
      const delays = level.enemies.map((w) => w.spawnDelay ?? 0)
      const times = Array.from({ length: RUN_SECONDS + 1 }, (_, i) => i)
      const expected = delays.flatMap((d, i) => (d > 0 ? [`tell ${i} @${d - WAVE_TELL_SECONDS}`, `arrive ${i} @${d}`] : []))
      for (const d of delays) expect(Number.isInteger(d), `${level.id} delay ${d}`).toBe(true)
      expect(run(delays, times).sort(), level.id).toEqual(expected.sort())
    }
  })
})

describe('onRoute', () => {
  it('meets every wave on the hard route, a hard-route wave on no other (#720)', () => {
    expect(onRoute({}, 'easy')).toBe(true)
    expect(onRoute({}, 'hard')).toBe(true)
    expect(onRoute({ route: 'hard' }, 'hard')).toBe(true)
    expect(onRoute({ route: 'hard' }, 'easy')).toBe(false)
  })
})

describe('waveWindows', () => {
  it('runs each wave until the next one, the boss or the end of the run', () => {
    expect(waveWindows([0, 20, 45], 55, 75)).toEqual([[0, 20], [20, 45], [45, 55]])
    expect(waveWindows([30, 0, 15], undefined, 60)).toEqual([[30, 60], [0, 15], [15, 30]])
    expect(waveWindows([0, 0], 10, 60)).toEqual([[0, 10], [0, 10]])
  })
})

describe('enemyCounts', () => {
  it('an escaped enemy stays in the total as a miss, never a hit (#480, #2101)', () => {
    expect(enemyCounts(10, 0, 0)).toEqual({ remaining: 10, total: 10, hit: 0 })
    expect(enemyCounts(10, 3, 0)).toEqual({ remaining: 7, total: 10, hit: 3 })
    // A climber topping out: still 3 hit of 10, and no longer left to shoot.
    expect(enemyCounts(10, 3, 1)).toEqual({ remaining: 6, total: 10, hit: 3 })
    // Every enemy killed or escaped: nothing left, so the run can clear.
    expect(enemyCounts(2, 1, 1)).toEqual({ remaining: 0, total: 2, hit: 1 })
    expect(enemiesLeft(5, 2, 3)).toBe(0)
  })

  it('the total never shrinks over a run, and hit never passes it (#2101)', () => {
    // A run's tally step by step: joins grow `spawned`, kills and escapes only ever add.
    const steps: [number, number, number][] = [[10, 0, 0], [10, 2, 1], [10, 2, 4], [14, 3, 4], [14, 3, 9], [17, 6, 9], [17, 6, 11]]
    let lastTotal = 0
    for (const [spawned, killed, escaped] of steps) {
      const { remaining, total, hit } = enemyCounts(spawned, killed, escaped)
      expect(total).toBeGreaterThanOrEqual(lastTotal)
      expect(hit).toBeLessThanOrEqual(total)
      expect(hit + remaining + escaped).toBe(total)
      lastTotal = total
    }
  })
})

it('openingWave is the last wave out at GO: the first with every wave delayed, none in a Boss Rush stage (#1011)', () => {
  const last = (...delays: (number | undefined)[]) => openingWave(delays.map((spawnDelay) => ({ spawnDelay })))
  expect([last(0, undefined, 9), last(4, 9), last()]).toEqual([1, 0, -1])
})
