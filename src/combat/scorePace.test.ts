import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RUN_SECONDS } from '@/levels/pacing'
import { runWrites } from '@/ui/screens/resultsStats'
import { runBest, useGameStore } from '@/store/useGameStore'
import { clearGhosts } from './ghostKey'
import { recordScore, resetGhostRecording, scoreMarks } from './ghostTrack.hot'
import { PACE_KEY, finishedPace, loadPace, raceLine, raceVerdict, savePace } from './scorePace'

/** A run scoring `perSecond` points a second throughout. */
const steady = (perSecond: number, seconds = RUN_SECONDS) => Array.from({ length: seconds + 1 }, (_, s) => s * perSecond)

beforeEach(() => {
  resetGhostRecording()
  const kept: Record<string, string> = {}
  const methods = {
    getItem: (k: string) => kept[k] ?? null,
    setItem: (k: string, v: string) => void (kept[k] = v),
    removeItem: (k: string) => void delete kept[k],
  }
  for (const [name, value] of Object.entries(methods)) Object.defineProperty(kept, name, { value })
  vi.stubGlobal('localStorage', kept)
})
afterEach(() => vi.unstubAllGlobals())

describe('the record', () => {
  it('keeps the score as each second began, whatever the frame rate', () => {
    for (const fps of [10, 60]) {
      resetGhostRecording()
      for (let f = 0; f <= 5 * fps; f++) recordScore(f / fps, Math.floor(f / fps) * 100)
      expect([...scoreMarks.at.subarray(0, scoreMarks.count)]).toEqual([0, 100, 200, 300, 400, 500])
    }
  })

  it('stands still while the timer does, and fills the seconds a long frame skipped', () => {
    recordScore(0, 0)
    for (let i = 0; i < 100; i++) recordScore(0.5, 50)
    expect(scoreMarks.count).toBe(1)
    recordScore(3.2, 70)
    expect(finishedPace(90)).toEqual([0, 70, 70, 70, 90])
  })

  it('never outgrows the ride, its last entry the final score', () => {
    recordScore(RUN_SECONDS + 5, 10)
    const pace = finishedPace(25)
    expect(pace).toHaveLength(RUN_SECONDS + 1)
    expect(pace[RUN_SECONDS]).toBe(25)
  })
})

describe('the save', () => {
  it('comes back for the best it was saved with, and no other', () => {
    savePace('level1', steady(10))
    expect(loadPace('level1', 600)).toEqual(steady(10))
    expect(loadPace('level1', 700)).toBeNull()
    expect(loadPace('level2', 600)).toBeNull()
  })

  it('reads anything damaged as no race', () => {
    const good = JSON.stringify(steady(10))
    const bad = ['', 'null', '600', '{}', '[]', good.slice(0, 40), '["600"]', '[null,600]']
    for (const raw of bad) {
      localStorage.setItem(PACE_KEY + 'level1', raw)
      expect(loadPace('level1', 600), raw).toBeNull()
    }
  })

  it('goes with Clear local data, and a blocked storage throws nothing', () => {
    savePace('level1', steady(10))
    clearGhosts()
    expect(loadPace('level1', 600)).toBeNull()
    vi.stubGlobal('localStorage', undefined)
    expect(() => savePace('level1', [1])).not.toThrow()
    expect(loadPace('level1', 1)).toBeNull()
  })

  it('is one per level: a Night Ride races the best run, by day or by night, and sets the next one', () => {
    savePace('level1', steady(10))
    useGameStore.setState({ savedScores: { level1: { level: 'level1', score: 600, maxScore: 1, stars: 1, timestamp: 0 } } })
    for (const variant of ['day', 'night'] as const) {
      useGameStore.getState().startRun('level1', { variant })
      const s = useGameStore.getState()
      expect(s.runVariant).toBe(variant)
      expect(loadPace(s.currentLevel!, runBest(s)!.score)).toEqual(steady(10))
      expect(runWrites(s.runMode, true).ghost).toBe(true)
    }
  })
})

describe('the line under the score', () => {
  const best = steady(100)

  it('says ahead, behind or level in words', () => {
    expect(raceLine([0, 220], 1, best)).toEqual({ text: '120 ahead of your best', lead: false })
    expect(raceLine([0, 0, 0, 0], 3, steady(500))).toEqual({ text: '1,500 behind your best', lead: false })
    expect(raceLine([0, 100], 1, best)?.text).toBe('Level with your best')
  })

  it('says nothing before either run scores', () => {
    expect(raceLine([], -1, best)).toBeNull()
    expect(raceLine([0], 0, best)).toBeNull()
  })

  it('holds a best run that ended early at its final score', () => {
    expect(raceLine([0, 100, 120, 120, 150], 4, [0, 100, 120])?.text).toBe('30 ahead of your best')
  })

  it('makes a moment of taking the lead from behind, two seconds long and twice a ride at most', () => {
    // Behind on odd seconds until 5, in front from 6 on; the lead changes hands at 2, 4 and 6.
    const run = [0, 50, 250, 250, 450, 450, 650, 750, 850]
    const leads = run.map((_, s) => raceLine(run, s, best)?.lead ?? false)
    expect(leads).toEqual([false, false, true, false, true, false, false, false, false])
    const once = [0, 50, 250, 350, 450]
    expect(once.map((_, s) => raceLine(once, s, best)?.lead ?? false)).toEqual([false, false, true, true, false])
    expect(raceLine(once, 2, best)?.text).toBe("You're in front by 50!")
  })
})

describe("the results' line", () => {
  it('names the ten seconds that decided it', () => {
    const best = steady(10)
    const lost = best.map((v, s) => v - Math.min(400, Math.max(0, s - 30) * 40))
    const won = best.map((v, s) => v + Math.min(200, Math.max(0, s - 50) * 20))
    expect(raceVerdict(lost, best)).toBe('You lost it with 30 seconds to go: 400 in the next ten')
    expect(raceVerdict(won, best)).toBe('You won it with 10 seconds to go: 200 in the next ten')
  })

  it('has nothing to say on a dead heat', () => {
    expect(raceVerdict(steady(10), steady(10))).toBeNull()
  })

  it('fits on a line', () => {
    const line = raceVerdict(steady(0), steady(0).map((_, s) => (s < 10 ? 0 : 12345)))!
    expect(line.length).toBeLessThan(60)
  })
})
