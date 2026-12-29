import { describe, expect, it } from 'vitest'
import { pendingStage, reportLoad, resetLoad, skipStage, type LoadStage } from '@/core/loadProgress'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { RUN_SECONDS } from '@/levels/pacing'
import type { GamePhase } from '@/types/game'
import { analyticsEventFor, createRideSmoothness, createRunEvents, shareEvent, smoothnessBucket, tensPercent, type RunSnapshot } from './analyticsEvents'

const level1 = getLevelConfig('level1')!

function snap(phase: GamePhase, extra: Partial<RunSnapshot> = {}): RunSnapshot {
  return { phase, runId: 1, currentLevel: 'level1', runMode: { mode: 'campaign' }, runFrom: 'select', score: 0, timeRemaining: RUN_SECONDS, ...extra }
}

describe('analyticsEventFor', () => {
  it('sends level_start when a run begins, with the screen that started it', () => {
    const start = (from: string) => ({ name: 'level_start', props: { level: 'level1', from } })
    expect(analyticsEventFor(snap('levelSelect', { currentLevel: null }), snap('playing'))).toEqual(start('select'))
    expect(analyticsEventFor(snap('levelSelect'), snap('countdown'))).toEqual(start('select'))
    expect(analyticsEventFor(snap('title', { currentLevel: null }), snap('loading', { runFrom: 'title' }))).toEqual(start('title'))
    expect(analyticsEventFor(snap('results'), snap('playing', { runFrom: 'results' }))).toEqual(start('results'))
    expect(analyticsEventFor(snap('results'), snap('countdown', { runFrom: 'results' }))).toEqual(start('results'))
  })

  it('sends level_start on a Restart from the pause menu, a new run without leaving one', () => {
    const start = { name: 'level_start', props: { level: 'level1', from: 'pause' } }
    expect(analyticsEventFor(snap('paused'), snap('countdown', { runId: 2, runFrom: 'pause' }))).toEqual(start)
    expect(analyticsEventFor(snap('playing'), snap('playing', { runId: 2, runFrom: 'pause' }))).toEqual(start)
  })

  it('tags any Daily Run start as daily, whichever screen started it', () => {
    const daily = { runMode: { mode: 'daily', dateKey: '2026-10-31' } } as const
    const event = { name: 'level_start', props: { level: 'level1', from: 'daily' } }
    expect(analyticsEventFor(snap('levelSelect'), snap('countdown', daily))).toEqual(event)
    expect(analyticsEventFor(snap('results'), snap('countdown', { ...daily, runFrom: 'results' }))).toEqual(event)
  })

  it('tags a start under a called house rule as rule, whichever screen started it (#2540)', () => {
    const called = { runMode: { mode: 'campaign', rule: { id: 'spread', line: 'x' } } } as const
    const event = { name: 'level_start', props: { level: 'level1', from: 'rule' } }
    expect(analyticsEventFor(snap('levelSelect'), snap('countdown', called))).toEqual(event)
    expect(analyticsEventFor(snap('results'), snap('countdown', { ...called, runFrom: 'results' }))).toEqual(event)
  })

  it('tags every turn of a passed gun as pass, never as a challenge (#2623)', () => {
    const turn = { runMode: { mode: 'pass', names: ['ACE', 'BOB'], order: [0, 1], scores: [900], beat: 900 }, runFrom: 'results' } as const
    expect(analyticsEventFor(snap('results'), snap('countdown', turn))).toEqual({ name: 'level_start', props: { level: 'level1', from: 'pass' } })
  })

  it("tags any start on a shared link's dare as challenge, a daily's and one without a score too (#2559)", () => {
    const event = { name: 'level_start', props: { level: 'level1', from: 'challenge' } }
    const modes: RunSnapshot['runMode'][] = [{ mode: 'campaign', beat: 900, guest: true }, { mode: 'campaign', beat: 0 }, { mode: 'daily', dateKey: '2026-10-31', beat: 900 }]
    for (const runMode of modes) {
      expect(analyticsEventFor(snap('title'), snap('loading', { runMode, runFrom: 'title' }))).toEqual(event)
      expect(analyticsEventFor(snap('results'), snap('countdown', { runMode, runFrom: 'results' }))).toEqual(event)
    }
  })

  it('sends nothing for a Boss Rush or Grand Tour stage: its start, its end or a quit (#1011, #1299)', () => {
    const rush = { runMode: { mode: 'bossRush', stage: 1, seconds: 20 } } as const
    const tour = { runMode: { mode: 'grandTour', stage: 1, score: 900 } } as const
    for (const run of [rush, tour]) {
      expect(analyticsEventFor(snap('levelSelect', run), snap('countdown', run))).toBeNull()
      expect(analyticsEventFor(snap('playing', run), snap('loading', { ...run, runId: 2 }))).toBeNull()
      expect(analyticsEventFor(snap('playing', run), snap('results', run))).toBeNull()
      expect(analyticsEventFor(snap('paused', run), snap('title', run))).toBeNull()
    }
  })

  it('counts a countdown that ends in GO as one start', () => {
    expect(analyticsEventFor(snap('countdown'), snap('playing'))).toBeNull()
    expect(analyticsEventFor(snap('countdown'), snap('paused'))).toBeNull()
  })

  it('does not count pausing or resuming', () => {
    expect(analyticsEventFor(snap('playing'), snap('paused'))).toBeNull()
    expect(analyticsEventFor(snap('paused'), snap('playing'))).toBeNull()
  })

  it('sends level_complete with the stars the results screen shows', () => {
    const score = level1.maxScore * 1.6
    expect(analyticsEventFor(snap('playing'), snap('results', { score, timeRemaining: 0 }))).toEqual({
      name: 'level_complete',
      props: { level: 'level1', stars: 2 },
    })
  })

  it('sends level_quit with the share of the timer used', () => {
    const timeRemaining = RUN_SECONDS * 0.75
    const quit = { name: 'level_quit', props: { level: 'level1', progress_pct: 20 } }
    expect(analyticsEventFor(snap('paused'), snap('levelSelect', { timeRemaining }))).toEqual(quit)
    expect(analyticsEventFor(snap('playing'), snap('title', { timeRemaining }))).toEqual(quit)
  })

  it('ignores menu navigation, leaving the results screen and repeated phases', () => {
    expect(analyticsEventFor(snap('title'), snap('levelSelect'))).toBeNull()
    expect(analyticsEventFor(snap('results'), snap('levelSelect'))).toBeNull()
    expect(analyticsEventFor(snap('playing'), snap('playing', { score: 50 }))).toBeNull()
  })

  it('sends nothing for an unknown level', () => {
    expect(analyticsEventFor(snap('levelSelect'), snap('playing', { currentLevel: 'nope' }))).toBeNull()
  })

  it('keeps every event to at most 2 properties: the level id, where a run started and small integers (Vercel Pro)', () => {
    const events = [
      analyticsEventFor(snap('levelSelect'), snap('playing')),
      analyticsEventFor(snap('playing'), snap('results', { score: 123.4 })),
      analyticsEventFor(snap('paused'), snap('title', { timeRemaining: 1.7 })),
    ]
    for (const event of events) {
      const values = Object.values(event!.props)
      expect(values.length).toBeLessThanOrEqual(2)
      for (const value of values) {
        expect(typeof value === 'number' ? Number.isInteger(value) : value === 'level1' || value === 'select').toBe(true)
      }
    }
  })
})

/** Feeds `createRunEvents` a run through `phases` from the title, its load waiting on `chunk` unless told otherwise. */
function ride(phases: GamePhase[], extra: Partial<RunSnapshot> = {}, waitingOn: () => LoadStage | null = () => 'chunk') {
  let ms = 5000
  const events = createRunEvents(() => ms, waitingOn)
  const sent: string[] = []
  let prev = snap('title', { runId: 0, currentLevel: null })
  const step = (next: RunSnapshot) => {
    const event = events.change(prev, next)
    if (event) sent.push(event.name)
    prev = next
  }
  for (const phase of phases) step(snap(phase, extra))
  const wait = (seconds: number) => (ms += seconds * 1000)
  return { events, sent, step, wait, last: () => prev }
}

describe('createRunEvents', () => {
  const abandon = (stage: string) => ({ name: 'level_abandon', props: { level: 'level1', stage } })

  it('sends one level_abandon on pagehide in each stage of a run', () => {
    const stages = ['loading', 'intro', 'countdown'] as const
    for (const [i, stage] of stages.entries()) {
      const { events, last } = ride(stages.slice(0, i + 1) as GamePhase[])
      expect(events.pageHide(last())).toEqual(abandon(stage === 'loading' ? 'loading_0_chunk' : stage))
      expect(events.pageHide(last())).toBeNull()
    }
    const { events, step } = ride(['loading', 'intro', 'countdown', 'playing'])
    step(snap('playing', { timeRemaining: RUN_SECONDS * 0.65 }))
    expect(events.pageHide(snap('playing', { timeRemaining: RUN_SECONDS * 0.65 }))).toEqual(abandon('playing_30'))
  })

  it.each([
    [0, 'loading_0_chunk'],
    [2.999, 'loading_0_chunk'],
    [3, 'loading_3_chunk'],
    [9.999, 'loading_3_chunk'],
    [10, 'loading_10_chunk'],
    [29.999, 'loading_10_chunk'],
    [30, 'loading_30_chunk'],
    [600, 'loading_30_chunk'],
  ])('after %s s on the loading screen an abandon reports %s', (seconds, stage) => {
    const { events, wait, last } = ride(['loading'])
    wait(seconds)
    expect(events.pageHide(last())).toEqual(abandon(stage))
  })

  describe('what the load was waiting on (#3017)', () => {
    it.each([
      ['chunk', 'loading_10_chunk'],
      ['scene', 'loading_10_scene'],
      ['shaders', 'loading_10_shaders'],
      ['audio', 'loading_10_audio'],
      [null, 'loading_10_frames'],
    ] as const)('a load waiting on %s reports %s', (waitingOn, stage) => {
      const { events, wait, last } = ride(['loading'], {}, () => waitingOn)
      wait(12)
      expect(events.pageHide(last())).toEqual(abandon(stage))
    })

    it('follows the real load to the moment the page goes, and passes over locked audio', () => {
      const leaveAfter = (done: LoadStage[], sceneReady: boolean, audioLocked: boolean) => {
        resetLoad('level1')
        for (const stage of done) reportLoad('level1', stage, 1)
        skipStage(audioLocked ? 'audio' : undefined)
        const { events, last } = ride(['loading'], {}, () => pendingStage(sceneReady))
        return events.pageHide(last())
      }
      expect(leaveAfter([], false, true)).toEqual(abandon('loading_0_chunk'))
      expect(leaveAfter(['chunk', 'scene'], false, true)).toEqual(abandon('loading_0_shaders'))
      expect(leaveAfter(['chunk', 'scene', 'shaders'], true, false)).toEqual(abandon('loading_0_audio'))
      expect(leaveAfter(['chunk', 'scene', 'shaders'], true, true)).toEqual(abandon('loading_0_frames'))
    })

    it('a reload while the download hangs says so once: no second abandon, no broken run, no quit', () => {
      const { events, sent, step, wait, last } = ride(['loading'])
      wait(45)
      expect(events.pageHide(last())).toEqual(abandon('loading_30_chunk'))
      expect(events.pageHide(last())).toBeNull()
      expect(events.broke('chunk', last())).toBeNull()
      step(snap('title'))
      expect(sent).toEqual(['level_start'])
    })

    it('a download that failed is the run breaking, and leaving its board adds nothing', () => {
      const { events, last } = ride(['loading'])
      expect(events.broke('chunk', last())).toEqual(abandon('chunk'))
      expect(events.pageHide(last())).toBeNull()
    })
  })

  it.each(['results', 'loading'] as const)("a new run's loading screen starts its own count (from %s)", (from) => {
    const { events, step, wait, last } = ride(from === 'results' ? ['loading', 'countdown', 'playing', from] : [from])
    wait(40)
    step(snap('loading', { runId: 2, runFrom: 'results' }))
    wait(4)
    expect(events.pageHide(last())).toEqual(abandon('loading_3_chunk'))
  })

  it('store changes during a load do not restart the count', () => {
    const { events, step, wait, last } = ride(['loading'])
    wait(8)
    step(snap('loading', { score: 1 }))
    wait(4)
    expect(events.pageHide(last())).toEqual(abandon('loading_10_chunk'))
  })

  it('names the stage the run paused in: closing a tab blurs and hides it first', () => {
    const intro = ride(['loading', 'intro', 'paused'])
    expect(intro.events.pageHide(intro.last())).toEqual(abandon('intro'))
    const countdown = ride(['loading', 'countdown', 'paused'])
    expect(countdown.events.pageHide(countdown.last())).toEqual(abandon('countdown'))
    const play = ride(['countdown', 'playing', 'paused'], { timeRemaining: RUN_SECONDS * 0.15 })
    expect(play.events.pageHide(play.last())).toEqual(abandon('playing_80'))
  })

  it('sends nothing outside a run, on the results screen, in a Boss Rush or a Grand Tour', () => {
    expect(ride(['levelSelect']).events.pageHide(snap('levelSelect'))).toBeNull()
    const done = ride(['countdown', 'playing', 'results'])
    expect(done.sent).toEqual(['level_start', 'level_complete'])
    expect(done.events.pageHide(done.last())).toBeNull()
    const rush = { runMode: { mode: 'bossRush', stage: 1, seconds: 20 } } as const
    const boss = ride(['countdown', 'playing', 'paused'], rush)
    expect(boss.sent).toEqual([])
    expect(boss.events.pageHide(boss.last())).toBeNull()
    const tour = ride(['countdown', 'playing', 'paused'], { runMode: { mode: 'grandTour', stage: 3, score: 900 } })
    expect(tour.sent).toEqual([])
    expect(tour.events.pageHide(tour.last())).toBeNull()
  })

  it('never sends level_abandon after a run sent level_quit', () => {
    const quit = ride(['countdown', 'playing', 'paused', 'levelSelect'])
    expect(quit.sent).toEqual(['level_start', 'level_quit'])
    expect(quit.events.pageHide(quit.last())).toBeNull()
  })

  it('restarting from the pause menu makes the new run the one an abandon reports', () => {
    const { events, step, sent } = ride(['countdown', 'playing', 'paused'])
    step(snap('countdown', { runId: 2, runFrom: 'pause' }))
    expect(sent).toEqual(['level_start', 'level_start'])
    expect(events.pageHide(snap('countdown', { runId: 2 }))).toEqual(abandon('countdown'))
  })

  it('a run restored from the back/forward cache sends nothing more: no second abandon, complete or quit', () => {
    const { events, step, sent, last } = ride(['countdown', 'playing', 'paused'])
    expect(events.pageHide(last())).toEqual(abandon('playing_0'))
    step(snap('playing'))
    step(snap('results', { timeRemaining: 0 }))
    expect(sent).toEqual(['level_start'])
    expect(events.pageHide(last())).toBeNull()
    step(snap('countdown', { runId: 2, runFrom: 'results' }))
    expect(sent).toEqual(['level_start', 'level_start'])
    expect(events.pageHide(last())).toEqual(abandon('countdown'))
  })

  it('keeps every run to two events, level_start and one ending, even abandoned then restored and played to its results', () => {
    for (const phases of [
      ['loading', 'intro', 'countdown', 'playing', 'results'],
      ['loading', 'intro', 'countdown', 'playing', 'paused', 'title'],
      ['loading', 'intro', 'paused', 'countdown', 'playing'],
    ] as GamePhase[][]) {
      const run = ride(phases)
      const hide = run.events.pageHide(run.last())
      if (hide) run.sent.push(hide.name)
      if (hide) run.step(snap('playing'))
      if (hide) run.step(snap('results'))
      expect(run.sent.length).toBe(2)
    }
  })

  describe('a run that broke (#2986)', () => {
    const stages = ['chunk', 'context_lost', 'error'] as const

    it.each(stages)('%s ends an open run once, whatever phase it is in, and nothing follows', (stage) => {
      const phases: GamePhase[] = ['loading', 'intro', 'countdown', 'playing', 'paused']
      for (let n = 1; n <= phases.length; n++) {
        const { events, sent, step, last } = ride(phases.slice(0, n))
        expect(events.broke(stage, last())).toEqual(abandon(stage))
        for (const again of stages) expect(events.broke(again, last())).toBeNull()
        expect(events.pageHide(last())).toBeNull()
        step(snap('title'))
        expect(sent).toEqual(['level_start'])
      }
    })

    it('a run that plays on to its results adds no second ending, and the next run reports again', () => {
      const { events, sent, step, last } = ride(['loading', 'countdown', 'playing'])
      events.broke('error', last())
      step(snap('results'))
      expect(sent).toEqual(['level_start'])
      step(snap('loading', { runId: 2, runFrom: 'results' }))
      expect(events.broke('chunk', last())).toEqual(abandon('chunk'))
    })

    it.each(stages)('%s sends nothing with no run open, after its ending, in a Boss Rush or a Grand Tour', (stage) => {
      const runs = [
        ride([]),
        ride(['levelSelect']),
        ride(['countdown', 'playing', 'results']),
        ride(['countdown', 'playing', 'paused', 'title']),
        ride(['loading', 'playing'], { runMode: { mode: 'bossRush', stage: 1, seconds: 20 } }),
        ride(['loading', 'playing'], { runMode: { mode: 'grandTour', stage: 3, score: 900 } }),
      ]
      for (const { events, last } of runs) expect(events.broke(stage, last())).toBeNull()
      const left = ride(['loading'])
      left.events.pageHide(left.last())
      expect(left.events.broke(stage, left.last())).toBeNull()
    })
  })
})

describe('tensPercent', () => {
  it('floors to whole tens and clamps to 0..100', () => {
    expect(tensPercent(0)).toBe(0)
    expect(tensPercent(0.999)).toBe(90)
    expect(tensPercent(1)).toBe(100)
    expect(tensPercent(1.3)).toBe(100)
    expect(tensPercent(-0.2)).toBe(0)
  })
})

describe('shareEvent', () => {
  it("carries the level and the method, and a Daily Run's share as level `daily` (#268)", () => {
    expect(shareEvent('level3', 'x', false)).toEqual({ name: 'share', props: { level: 'level3', method: 'x' } })
    expect(shareEvent('level3', 'image_native', true)).toEqual({ name: 'share', props: { level: 'daily', method: 'image_native' } })
  })
})

describe('ride_smoothness (#2967)', () => {
  it('puts each bucket edge in the lower bucket', () => {
    const edges = [[1, 'le17'], [17, 'le17'], [17.25, 'le25'], [25, 'le25'], [25.25, 'le34'], [34, 'le34'], [34.25, 'le50'], [50, 'le50'], [50.25, 'gt50'], [100, 'gt50']] as const
    for (const [ms, bucket] of edges) expect(smoothnessBucket(ms), `${ms} ms`).toBe(bucket)
  })

  /** A page load: feeds store changes through the run events, as `main.tsx` does, and keeps the smoothness ones. */
  function pageLoad(p95Ms = 16.75) {
    const runs = createRunEvents(() => 0, () => null)
    const smoothness = createRideSmoothness()
    return {
      runs,
      change(prev: RunSnapshot, next: RunSnapshot, p95 = p95Ms) {
        const event = runs.change(prev, next)
        return event && smoothness(event, next.runMode, p95)
      },
    }
  }

  it('goes with a finished ride, once per level per page load, carrying only the level and the bucket', () => {
    const { change } = pageLoad()
    expect(change(snap('levelSelect'), snap('playing'))).toBeNull()
    expect(change(snap('playing'), snap('results'))).toEqual({ name: 'ride_smoothness', props: { level: 'level1', p95: 'le17' } })
    const again = { runId: 2 }
    expect(change(snap('results'), snap('playing', again))).toBeNull()
    expect(change(snap('playing', again), snap('results', again), 60)).toBeNull()
    const other = { runId: 3, currentLevel: 'level2' }
    expect(change(snap('playing', other), snap('results', other), 60)).toEqual({ name: 'ride_smoothness', props: { level: 'level2', p95: 'gt50' } })
  })

  it('sends nothing for a quit or an abandoned ride, even one that finishes after a restore', () => {
    const { runs, change } = pageLoad()
    change(snap('levelSelect'), snap('playing'))
    expect(change(snap('paused'), snap('title'))).toBeNull()
    const second = { runId: 2 }
    change(snap('title'), snap('playing', second))
    expect(runs.pageHide(snap('playing', second))?.name).toBe('level_abandon')
    expect(change(snap('playing', second), snap('results', second))).toBeNull()
  })

  it("counts campaign rides only, and a skipped finish doesn't use up the level's event", () => {
    const { change } = pageLoad()
    const others: RunSnapshot['runMode'][] = [
      { mode: 'daily', dateKey: '2026-10-31' },
      { mode: 'together', pads: 2 },
      { mode: 'pass', names: ['ACE', 'BOB'], order: [0, 1], scores: [], beat: 0 },
      { mode: 'bossRush', stage: 1, seconds: 20 },
    ]
    for (const runMode of others) expect(change(snap('playing', { runMode }), snap('results', { runMode }))).toBeNull()
    expect(change(snap('playing'), snap('results'), 0)).toBeNull()
    expect(change(snap('playing'), snap('results'))).not.toBeNull()
  })
})
